-- ============================================================================
-- Migration 089: "Archive" (Bulk Actions MVP: Download/Delete/Verify/
-- Archive/Export, confirmed scope) needs its own concept -- the existing
-- checklist_instance_items.status enum (pending/uploaded/verified/
-- rejected) has no "archived" state, and conflating archive with delete
-- would lose the "still exists, just hidden from the default Hub view"
-- semantics every DMS user expects from "Archive". A plain boolean on
-- uploaded_files, defaulting the Hub's own queries to archived=false
-- unless a view explicitly asks for archived documents.
-- ============================================================================

alter table documents.uploaded_files add column archived boolean not null default false;
create index idx_uploaded_files_archived on documents.uploaded_files (archived) where deleted_at is null;

create or replace function documents.set_uploaded_file_archived(
  p_uploaded_file_id uuid,
  p_archived boolean,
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

  if not found or v_file.deleted_at is not null then
    raise exception 'Document % not found, or not visible to you.', p_uploaded_file_id;
  end if;

  update documents.uploaded_files set archived = p_archived where id = p_uploaded_file_id;

  select * into v_item from documents.checklist_instance_items where id = v_file.checklist_instance_item_id;
  select * into v_instance from documents.checklist_instances where id = v_item.checklist_instance_id;

  perform core.publish_domain_event(
    p_uploaded_file_id, 'uploaded_file', case when p_archived then 'DocumentArchived' else 'DocumentUnarchived' end,
    jsonb_build_object('uploaded_file_id', p_uploaded_file_id, 'owner_type', v_instance.owner_type, 'owner_id', v_instance.owner_id),
    'documents', v_instance.company_id, v_instance.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function documents.set_uploaded_file_archived(uuid, boolean, uuid) to authenticated;
