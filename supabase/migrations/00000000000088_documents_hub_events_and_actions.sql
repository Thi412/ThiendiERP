-- ============================================================================
-- Migration 088: Timeline events for Documents Hub (per the confirmed
-- decision: Uploaded/Verified/Rejected/Replaced/Deleted all publish real
-- domain events), plus the new delete/restore functions Bulk Actions
-- (Download/Delete/Verify/Archive/Export -- MVP scope, confirmed) needs.
--
-- Touching documents.upload_checklist_document()/verify_checklist_item()/
-- reject_checklist_item() -- the frozen Checklist Engine -- is the
-- explicitly-approved exception here (adding event publishing is the
-- same class of additive, non-breaking change already applied to this
-- engine for the branch_id security patch, migrations 061/064). No
-- existing behavior changes; every function's own return value, error
-- conditions, and side effects on checklist_instance_items/
-- checklist_instances are identical to before.
-- ============================================================================

drop function if exists documents.upload_checklist_document(uuid, text, text, text, bigint);

create or replace function documents.upload_checklist_document(
  p_checklist_instance_item_id uuid,
  p_storage_path               text,
  p_original_filename          text,
  p_mime_type                  text,
  p_size_bytes                 bigint,
  p_correlation_id             uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = documents, core, public
as $$
declare
  v_next_version int;
  v_file_id      uuid;
  v_item         documents.checklist_instance_items%rowtype;
  v_instance     documents.checklist_instances%rowtype;
  v_actor        uuid;
begin
  if not core.current_role_has_permission('documents.checklist.upload') then
    raise exception 'Missing permission: documents.checklist.upload';
  end if;

  v_actor := core.current_user_id();

  select * into v_item from documents.checklist_instance_items where id = p_checklist_instance_item_id;

  if not found then
    raise exception 'Checklist item % not found, or not visible to you.', p_checklist_instance_item_id;
  end if;

  select * into v_instance from documents.checklist_instances where id = v_item.checklist_instance_id;

  select coalesce(max(version), 0) + 1 into v_next_version
  from documents.uploaded_files
  where checklist_instance_item_id = p_checklist_instance_item_id;

  insert into documents.uploaded_files (
    checklist_instance_item_id, version, storage_path, original_filename, mime_type, size_bytes, uploaded_by
  ) values (
    p_checklist_instance_item_id, v_next_version, p_storage_path, p_original_filename, p_mime_type, p_size_bytes,
    v_actor
  )
  returning id into v_file_id;

  update documents.checklist_instance_items
  set status = 'uploaded', rejected_reason = null, updated_at = now()
  where id = p_checklist_instance_item_id;

  if not found then
    raise exception 'Checklist item % not found, or not visible to you.', p_checklist_instance_item_id;
  end if;

  perform core.publish_domain_event(
    v_file_id, 'uploaded_file',
    case when v_next_version = 1 then 'DocumentUploaded' else 'DocumentReplaced' end,
    jsonb_build_object(
      'uploaded_file_id', v_file_id, 'checklist_instance_item_id', p_checklist_instance_item_id,
      'version', v_next_version, 'original_filename', p_original_filename,
      'owner_type', v_instance.owner_type, 'owner_id', v_instance.owner_id
    ),
    'documents', v_instance.company_id, v_instance.branch_id, p_correlation_id, v_actor
  );

  return v_file_id;
end;
$$;

grant execute on function documents.upload_checklist_document(uuid, text, text, text, bigint, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- verify_checklist_item() -- adds a per-item DocumentVerified event
-- alongside the existing instance-level ChecklistCompleted (unchanged).
-- ----------------------------------------------------------------------------
drop function if exists documents.verify_checklist_item(uuid);

create or replace function documents.verify_checklist_item(
  p_checklist_instance_item_id uuid,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = documents, core, public
as $$
declare
  v_item     documents.checklist_instance_items%rowtype;
  v_instance documents.checklist_instances%rowtype;
  v_remaining_required int;
  v_seq bigint;
  v_actor uuid;
begin
  if not core.current_role_has_permission('documents.checklist.verify') then
    raise exception 'Missing permission: documents.checklist.verify';
  end if;

  v_actor := core.current_user_id();

  select * into v_item from documents.checklist_instance_items where id = p_checklist_instance_item_id for update;

  if not found then
    raise exception 'Checklist item % not found, or not visible to you.', p_checklist_instance_item_id;
  end if;

  if v_item.status <> 'uploaded' then
    raise exception 'Checklist item % cannot be verified from status "%": only uploaded may transition to verified.',
      p_checklist_instance_item_id, v_item.status;
  end if;

  update documents.checklist_instance_items
  set status = 'verified', updated_at = now()
  where id = p_checklist_instance_item_id;

  select * into v_instance from documents.checklist_instances where id = v_item.checklist_instance_id;

  if not found then
    raise exception 'Checklist instance % not found, or not visible to you.', v_item.checklist_instance_id;
  end if;

  perform core.publish_domain_event(
    p_checklist_instance_item_id, 'checklist_instance_item', 'DocumentVerified',
    jsonb_build_object(
      'checklist_instance_item_id', p_checklist_instance_item_id, 'label', v_item.label,
      'owner_type', v_instance.owner_type, 'owner_id', v_instance.owner_id
    ),
    'documents', v_instance.company_id, v_instance.branch_id, p_correlation_id, v_actor
  );

  select count(*) into v_remaining_required
  from documents.checklist_instance_items
  where checklist_instance_id = v_instance.id
    and is_required
    and status <> 'verified';

  if v_remaining_required = 0 then
    update documents.checklist_instances
    set status = 'completed', updated_at = now()
    where id = v_instance.id;

    if not found then
      raise exception 'Not permitted to complete checklist instance %, or it no longer exists.', v_instance.id;
    end if;

    select coalesce(max(sequence_number), 0) + 1 into v_seq
    from core.domain_events where aggregate_id = v_instance.id;

    insert into core.domain_events (
      aggregate_id, aggregate_type, event_name, payload, sequence_number, published_by_module, company_id, branch_id
    ) values (
      v_instance.id, 'checklist_instance', 'ChecklistCompleted',
      jsonb_build_object(
        'checklist_instance_id', v_instance.id, 'module', v_instance.module,
        'owner_type', v_instance.owner_type, 'owner_id', v_instance.owner_id
      ),
      v_seq, 'documents', v_instance.company_id, v_instance.branch_id
    );
  end if;
end;
$$;

grant execute on function documents.verify_checklist_item(uuid, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- reject_checklist_item() -- adds DocumentRejected.
-- ----------------------------------------------------------------------------
drop function if exists documents.reject_checklist_item(uuid, text);

create or replace function documents.reject_checklist_item(
  p_checklist_instance_item_id uuid,
  p_reason text,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = documents, core, public
as $$
declare
  v_item documents.checklist_instance_items%rowtype;
  v_instance documents.checklist_instances%rowtype;
  v_actor uuid;
begin
  if not core.current_role_has_permission('documents.checklist.verify') then
    raise exception 'Missing permission: documents.checklist.verify';
  end if;

  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'A reason is required to reject a checklist document.';
  end if;

  v_actor := core.current_user_id();

  select * into v_item from documents.checklist_instance_items where id = p_checklist_instance_item_id for update;

  if not found or v_item.status <> 'uploaded' then
    raise exception 'Checklist item % cannot be rejected from its current status, or is not visible to you.',
      p_checklist_instance_item_id;
  end if;

  update documents.checklist_instance_items
  set status = 'rejected', rejected_reason = p_reason, updated_at = now()
  where id = p_checklist_instance_item_id;

  select * into v_instance from documents.checklist_instances where id = v_item.checklist_instance_id;

  perform core.publish_domain_event(
    p_checklist_instance_item_id, 'checklist_instance_item', 'DocumentRejected',
    jsonb_build_object(
      'checklist_instance_item_id', p_checklist_instance_item_id, 'label', v_item.label, 'reason', p_reason,
      'owner_type', v_instance.owner_type, 'owner_id', v_instance.owner_id
    ),
    'documents', v_instance.company_id, v_instance.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function documents.reject_checklist_item(uuid, text, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- documents.delete_uploaded_file() -- NEW. Soft-delete only
-- (deleted_at, already an existing column). Note: the existing
-- uploaded_files_update RLS policy has no explicit permission check of
-- its own (only company/branch scoping) -- fine for the low-risk
-- metadata edits Documents Hub's updateDocumentMetadata() already
-- performs via raw UPDATE, but deletion is NOT a low-risk field, so it
-- gets its own explicit-permission-checked function, never routed
-- through a raw update, matching this codebase's own established rule.
-- ----------------------------------------------------------------------------
create or replace function documents.delete_uploaded_file(
  p_uploaded_file_id uuid,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = documents, core, public
as $$
declare
  v_file documents.uploaded_files%rowtype;
  v_item documents.checklist_instance_items%rowtype;
  v_instance documents.checklist_instances%rowtype;
  v_actor uuid;
begin
  if not core.current_role_has_permission('documents.checklist.verify') then
    raise exception 'Missing permission: documents.checklist.verify';
  end if;

  v_actor := core.current_user_id();

  select * into v_file from documents.uploaded_files where id = p_uploaded_file_id for update;

  if not found then
    raise exception 'Document % not found, or not visible to you.', p_uploaded_file_id;
  end if;

  if v_file.deleted_at is not null then
    raise exception 'Document % is already deleted.', p_uploaded_file_id;
  end if;

  select * into v_item from documents.checklist_instance_items where id = v_file.checklist_instance_item_id;
  select * into v_instance from documents.checklist_instances where id = v_item.checklist_instance_id;

  update documents.uploaded_files
  set deleted_at = now()
  where id = p_uploaded_file_id;

  perform core.publish_domain_event(
    p_uploaded_file_id, 'uploaded_file', 'DocumentDeleted',
    jsonb_build_object(
      'uploaded_file_id', p_uploaded_file_id, 'original_filename', v_file.original_filename,
      'owner_type', v_instance.owner_type, 'owner_id', v_instance.owner_id
    ),
    'documents', v_instance.company_id, v_instance.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function documents.delete_uploaded_file(uuid, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- documents.restore_uploaded_file_version() -- NEW. "Restore" means
-- creating a NEW version that copies an OLDER version's stored content
-- reference, per the confirmed decision: history stays immutable, never
-- overwritten. The restored version becomes the new "current" version
-- (highest version number), the old versions remain exactly as they
-- were.
-- ----------------------------------------------------------------------------
create or replace function documents.restore_uploaded_file_version(
  p_checklist_instance_item_id uuid,
  p_source_version int,
  p_correlation_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = documents, core, public
as $$
declare
  v_source documents.uploaded_files%rowtype;
  v_instance documents.checklist_instances%rowtype;
  v_item documents.checklist_instance_items%rowtype;
  v_next_version int;
  v_file_id uuid;
  v_actor uuid;
begin
  if not core.current_role_has_permission('documents.checklist.upload') then
    raise exception 'Missing permission: documents.checklist.upload';
  end if;

  v_actor := core.current_user_id();

  select * into v_source from documents.uploaded_files
  where checklist_instance_item_id = p_checklist_instance_item_id and version = p_source_version;

  if not found then
    raise exception 'Version % of this document was not found, or is not visible to you.', p_source_version;
  end if;

  select * into v_item from documents.checklist_instance_items where id = p_checklist_instance_item_id;
  select * into v_instance from documents.checklist_instances where id = v_item.checklist_instance_id;

  select coalesce(max(version), 0) + 1 into v_next_version
  from documents.uploaded_files
  where checklist_instance_item_id = p_checklist_instance_item_id;

  insert into documents.uploaded_files (
    checklist_instance_item_id, version, bucket, storage_path, original_filename, mime_type, size_bytes,
    country, expiry_date, issue_date, tags, uploaded_by
  ) values (
    p_checklist_instance_item_id, v_next_version, v_source.bucket, v_source.storage_path, v_source.original_filename,
    v_source.mime_type, v_source.size_bytes, v_source.country, v_source.expiry_date, v_source.issue_date,
    v_source.tags, v_actor
  )
  returning id into v_file_id;

  update documents.checklist_instance_items
  set status = 'uploaded', rejected_reason = null, updated_at = now()
  where id = p_checklist_instance_item_id;

  perform core.publish_domain_event(
    v_file_id, 'uploaded_file', 'DocumentVersionRestored',
    jsonb_build_object(
      'uploaded_file_id', v_file_id, 'checklist_instance_item_id', p_checklist_instance_item_id,
      'restored_from_version', p_source_version, 'new_version', v_next_version,
      'owner_type', v_instance.owner_type, 'owner_id', v_instance.owner_id
    ),
    'documents', v_instance.company_id, v_instance.branch_id, p_correlation_id, v_actor
  );

  return v_file_id;
end;
$$;

grant execute on function documents.restore_uploaded_file_version(uuid, int, uuid) to authenticated;
