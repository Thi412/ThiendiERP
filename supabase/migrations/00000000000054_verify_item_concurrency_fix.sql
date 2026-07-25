-- ============================================================================
-- Migration 054: CONCURRENCY FIX — serialize the "verify last required item
-- completes the instance" check in documents.verify_checklist_item().
--
-- DISCOVERED AND REPRODUCED LIVE during this round's production-readiness
-- review (event safety / race conditions section): two concurrent calls to
-- verify_checklist_item(), each for a DIFFERENT item of the SAME instance
-- (the realistic case of two staff members, or one staff member with two
-- browser tabs, verifying the last two required documents at nearly the
-- same moment), can BOTH read "1 remaining required item" under READ
-- COMMITTED isolation — each transaction's SELECT COUNT(*) cannot see the
-- other's still-uncommitted UPDATE. Confirmed with a controlled two-session
-- test: both sessions independently observed remaining=1 at their check
-- point, yet after both committed, the underlying data was fully verified
-- (0 actually remaining). NEITHER call completed the instance, and — since
-- no further `uploaded` items exist to trigger another verify call —
-- the instance would be PERMANENTLY stuck at `in_progress`, and
-- `ChecklistCompleted` would never publish, silently.
--
-- THE FIX: acquire an exclusive row lock on the checklist_instances row
-- itself (`SELECT ... FOR UPDATE`) before counting remaining required
-- items. This serializes the completion-check per INSTANCE (not per
-- item): a second concurrent verify_checklist_item() call for a different
-- item of the same instance now BLOCKS at this SELECT until the first
-- call's transaction commits, at which point its own count query correctly
-- observes the first call's already-committed change. Verifying items on
-- DIFFERENT instances is entirely unaffected — locks are per-row, not
-- table-wide, so this adds no contention across unrelated checklists.
-- ============================================================================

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

  -- CONCURRENCY FIX: lock the instance row now, before counting remaining
  -- required items. Any other concurrent verify_checklist_item() call
  -- touching a DIFFERENT item of this SAME instance will block here until
  -- this transaction commits or rolls back — turning the "check remaining,
  -- then maybe complete" sequence into an effectively atomic, serialized
  -- operation per instance, without needing a table-wide lock.
  select * into v_instance from documents.checklist_instances where id = v_item.checklist_instance_id for update;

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
