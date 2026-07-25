-- ============================================================================
-- Migration 044: Document Checklist Engine functions (SRS-026).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- documents.create_checklist_instance() — the auto-generation entry point
-- SRS-026 requires ("auto-generated checklist instances when a Case/
-- Enrollment is created"). SECURITY DEFINER so it can be called from
-- inside another module's own SECURITY DEFINER function (e.g.
-- immigration.handle_contract_signed(), migration 046) or directly by a
-- permitted human/service — same shape as crm.upsert_draft_contract(),
-- which is likewise called from multiple places without ever duplicating
-- its own logic.
--
-- Template matching (the "Rule Engine" requirement): the `criteria <@
-- p_criteria` containment check means a template applies only if EVERY
-- key/value it declares is also present in the case's own context — an
-- empty-criteria template matches everything in its module (a sensible
-- default/fallback). Ties are broken by preferring the template with the
-- MOST criteria keys (the most specific match wins).
-- ----------------------------------------------------------------------------
create or replace function documents.create_checklist_instance(
  p_module      text,
  p_owner_type  text,
  p_owner_id    uuid,
  p_company_id  uuid,
  p_branch_id   uuid,
  p_criteria    jsonb default '{}'::jsonb,
  p_assigned_to uuid default null
)
returns uuid  -- the new checklist_instance_id, or NULL if no matching template exists
language plpgsql
security definer
set search_path = documents, core, public
as $$
declare
  v_template_id       uuid;
  v_instance_id       uuid;
  v_item              record;
begin
  -- Idempotency: exactly one checklist instance per owner
  -- (documents.checklist_instances' own unique(owner_type, owner_id)
  -- constraint is the ground truth; this check just avoids a needless
  -- constraint-violation round trip on a predictable replay).
  select id into v_instance_id from documents.checklist_instances
  where owner_type = p_owner_type and owner_id = p_owner_id;

  if v_instance_id is not null then
    return v_instance_id;
  end if;

  select id into v_template_id
  from documents.checklist_templates
  where module = p_module
    and is_active
    and deleted_at is null
    and company_id = p_company_id
    and criteria <@ p_criteria
  order by (select count(*) from jsonb_object_keys(criteria)) desc
  limit 1;

  if v_template_id is null then
    -- No template configured for this module/criteria combination yet —
    -- correctly no-op rather than creating an empty, meaningless
    -- checklist. Settings (a future round) is where someone would add one.
    return null;
  end if;

  insert into documents.checklist_instances (
    company_id, branch_id, module, owner_type, owner_id, template_id, assigned_to
  ) values (
    p_company_id, p_branch_id, p_module, p_owner_type, p_owner_id, v_template_id, p_assigned_to
  )
  returning id into v_instance_id;

  for v_item in
    select * from documents.checklist_template_items where template_id = v_template_id order by sort_order
  loop
    insert into documents.checklist_instance_items (
      checklist_instance_id, template_item_id, label, description, document_type,
      is_required, sort_order, due_date
    ) values (
      v_instance_id, v_item.id, v_item.label, v_item.description, v_item.document_type,
      v_item.is_required, v_item.sort_order,
      case when v_item.due_in_days is not null then (current_date + v_item.due_in_days) else null end
    );
  end loop;

  return v_instance_id;
end;
$$;

grant execute on function documents.create_checklist_instance(text, text, uuid, uuid, uuid, jsonb, uuid) to authenticated;
grant execute on function documents.create_checklist_instance(text, text, uuid, uuid, uuid, jsonb, uuid) to service_role;

-- ----------------------------------------------------------------------------
-- documents.upload_checklist_document() — versioned upload (never an
-- overwrite). Marks the instance item 'uploaded'; verification is always a
-- separate, explicit human (or AI-assisted-but-human-confirmed) step.
-- ----------------------------------------------------------------------------
create or replace function documents.upload_checklist_document(
  p_checklist_instance_item_id uuid,
  p_storage_path               text,
  p_original_filename          text,
  p_mime_type                  text,
  p_size_bytes                 bigint
)
returns uuid  -- the new uploaded_files id
language plpgsql
security invoker
set search_path = documents, core, public
as $$
declare
  v_next_version int;
  v_file_id      uuid;
begin
  if not core.current_role_has_permission('documents.checklist.upload') then
    raise exception 'Missing permission: documents.checklist.upload';
  end if;

  select coalesce(max(version), 0) + 1 into v_next_version
  from documents.uploaded_files
  where checklist_instance_item_id = p_checklist_instance_item_id;

  insert into documents.uploaded_files (
    checklist_instance_item_id, version, storage_path, original_filename, mime_type, size_bytes, uploaded_by
  ) values (
    p_checklist_instance_item_id, v_next_version, p_storage_path, p_original_filename, p_mime_type, p_size_bytes,
    core.current_user_id()
  )
  returning id into v_file_id;

  update documents.checklist_instance_items
  set status = 'uploaded', rejected_reason = null, updated_at = now()
  where id = p_checklist_instance_item_id;

  if not found then
    raise exception 'Checklist item % not found, or not visible to you.', p_checklist_instance_item_id;
  end if;

  return v_file_id;
end;
$$;

grant execute on function documents.upload_checklist_document(uuid, text, text, text, bigint) to authenticated;

-- ----------------------------------------------------------------------------
-- documents.record_ai_verification() — called after an AI Gateway job
-- (SRS-019) inspects an upload. Writes ONLY ai_verification_status/notes —
-- never the instance item's own human-facing `status`, per SRS-001 §8's
-- "AI suggests, a human decides" principle, applied literally: the AI's
-- opinion is visible, but a human must still call
-- documents.verify_checklist_item() below to actually mark it Verified.
-- ----------------------------------------------------------------------------
create or replace function documents.record_ai_verification(
  p_uploaded_file_id uuid,
  p_status           text,
  p_notes            text
)
returns void
language plpgsql
security invoker
set search_path = documents, core, public
as $$
begin
  if p_status not in ('looks_correct', 'flagged', 'not_applicable') then
    raise exception 'Invalid AI verification status: %', p_status;
  end if;

  update documents.uploaded_files
  set ai_verification_status = p_status, ai_verification_notes = p_notes
  where id = p_uploaded_file_id;

  if not found then
    raise exception 'Uploaded file % not found, or not visible to you.', p_uploaded_file_id;
  end if;
end;
$$;

grant execute on function documents.record_ai_verification(uuid, text, text) to authenticated;

-- ----------------------------------------------------------------------------
-- documents.verify_checklist_item() / documents.reject_checklist_item() —
-- the human decision. Verifying the LAST required item automatically
-- completes the instance and publishes ChecklistCompleted — the "Workflow
-- integration" requirement: any future module can subscribe to this event
-- (Event Bus, PROJECT_DOCUMENTATION.md §8.2) exactly like Finance/
-- Education/Immigration already subscribe to ContractSigned.
-- ----------------------------------------------------------------------------
create or replace function documents.verify_checklist_item(p_checklist_instance_item_id uuid)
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
begin
  if not core.current_role_has_permission('documents.checklist.verify') then
    raise exception 'Missing permission: documents.checklist.verify';
  end if;

  select * into v_item from documents.checklist_instance_items where id = p_checklist_instance_item_id;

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

  select count(*) into v_remaining_required
  from documents.checklist_instance_items
  where checklist_instance_id = v_instance.id
    and is_required
    and status <> 'verified';

  if v_remaining_required = 0 then
    update documents.checklist_instances
    set status = 'completed', updated_at = now()
    where id = v_instance.id;

    select coalesce(max(sequence_number), 0) + 1 into v_seq
    from core.domain_events where aggregate_id = v_instance.id;

    insert into core.domain_events (
      aggregate_id, aggregate_type, event_name, payload, sequence_number, published_by_module, company_id
    ) values (
      v_instance.id, 'checklist_instance', 'ChecklistCompleted',
      jsonb_build_object(
        'checklist_instance_id', v_instance.id, 'module', v_instance.module,
        'owner_type', v_instance.owner_type, 'owner_id', v_instance.owner_id
      ),
      v_seq, 'documents', v_instance.company_id
    );
  end if;
end;
$$;

grant execute on function documents.verify_checklist_item(uuid) to authenticated;

create or replace function documents.reject_checklist_item(p_checklist_instance_item_id uuid, p_reason text)
returns void
language plpgsql
security invoker
set search_path = documents, core, public
as $$
begin
  if not core.current_role_has_permission('documents.checklist.verify') then
    raise exception 'Missing permission: documents.checklist.verify';
  end if;

  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'A reason is required to reject a checklist document.';
  end if;

  update documents.checklist_instance_items
  set status = 'rejected', rejected_reason = p_reason, updated_at = now()
  where id = p_checklist_instance_item_id
    and status = 'uploaded';

  if not found then
    raise exception 'Checklist item % cannot be rejected from its current status, or is not visible to you.',
      p_checklist_instance_item_id;
end if;
end;
$$;

grant execute on function documents.reject_checklist_item(uuid, text) to authenticated;

-- ----------------------------------------------------------------------------
-- documents.send_overdue_reminders() — deadline reminders (SRS-026).
-- SECURITY DEFINER, service_role-only: intended to be called on a schedule
-- (the same "needs a cron, not run automatically inside this codebase"
-- honesty already documented for the Event Bus dispatcher,
-- supabase/functions/event-dispatcher/index.ts). Creates one
-- core.notifications row per assigned user with at least one overdue item
-- — batched per user, not one notification per overdue document, to avoid
-- spamming.
-- ----------------------------------------------------------------------------
create or replace function documents.send_overdue_reminders()
returns int  -- number of notifications created
language plpgsql
security definer
set search_path = documents, core, public
as $$
declare
  v_count int := 0;
  v_row record;
begin
  for v_row in
    select ci.assigned_to, count(*) as overdue_count
    from documents.checklist_instances ci
    join documents.checklist_instance_items cii on cii.checklist_instance_id = ci.id
    where ci.status = 'in_progress'
      and cii.status in ('pending', 'rejected')
      and cii.due_date is not null
      and cii.due_date < current_date
      and ci.assigned_to is not null
    group by ci.assigned_to
  loop
    insert into core.notifications (user_id, title, body, channel, status)
    values (
      v_row.assigned_to,
      'Overdue checklist documents',
      v_row.overdue_count || ' document(s) are past their due date and still need attention.',
      'in_app',
      'pending'
    );
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

grant execute on function documents.send_overdue_reminders() to service_role;
