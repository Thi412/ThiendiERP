-- ============================================================================
-- Migration 047: defensive fixes to Document Checklist Engine functions,
-- all discovered via this round's verification script.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Fix 1: documents.verify_checklist_item() now checks the outcome of its
-- own UPDATE to checklist_instances (belt-and-suspenders on top of
-- migration 046's RLS policy fix — if a future policy change ever
-- reintroduces a silent no-op, this raises instead of publishing a
-- misleading "completed" event for an instance that didn't actually
-- complete).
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

  if not found then
    raise exception 'Checklist instance % not found, or not visible to you.', v_item.checklist_instance_id;
  end if;

  select count(*) into v_remaining_required
  from documents.checklist_instance_items
  where checklist_instance_id = v_instance.id
    and is_required
    and status <> 'verified';

  if v_remaining_required = 0 then
    update documents.checklist_instances
    set status = 'completed', updated_at = now()
    where id = v_instance.id;

    -- The defensive guard this migration adds: if THIS update silently
    -- affects zero rows (e.g. a future RLS regression), stop here rather
    -- than publishing an event describing a completion that didn't happen.
    if not found then
      raise exception 'Not permitted to complete checklist instance %, or it no longer exists.', v_instance.id;
    end if;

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

-- ----------------------------------------------------------------------------
-- Fix 2: documents.send_overdue_reminders() — core.notifications requires
-- company_id NOT NULL (migration 003), which this function's original
-- INSERT never supplied. Fixed by joining through to the assigned user's
-- own company_id.
-- ----------------------------------------------------------------------------
create or replace function documents.send_overdue_reminders()
returns int
language plpgsql
security definer
set search_path = documents, core, public
as $$
declare
  v_count int := 0;
  v_row record;
begin
  for v_row in
    select ci.assigned_to, ci.company_id, count(*) as overdue_count
    from documents.checklist_instances ci
    join documents.checklist_instance_items cii on cii.checklist_instance_id = ci.id
    where ci.status = 'in_progress'
      and cii.status in ('pending', 'rejected')
      and cii.due_date is not null
      and cii.due_date < current_date
      and ci.assigned_to is not null
    group by ci.assigned_to, ci.company_id
  loop
    insert into core.notifications (company_id, user_id, title, body, channel, status)
    values (
      v_row.company_id,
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
