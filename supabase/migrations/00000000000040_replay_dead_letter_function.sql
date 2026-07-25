-- ============================================================================
-- Migration 040: core.replay_dead_letter_event()
-- Refs: SRS-024 §9 (Event Bus Dead Letter Queue review screen),
-- PROJECT_DOCUMENTATION.md §8.1.
--
-- Resets the ORIGINAL domain_events row so the dispatcher picks it up
-- again on its next run (dispatched_at/attempt_count/next_retry_at all
-- cleared), and marks the dead-letter row resolved. SECURITY DEFINER
-- because it touches core.domain_events, which has no UPDATE policy for
-- `authenticated` at all (migration 008's design: only the dispatcher,
-- via service_role, ever marks an event dispatched/retried) — a human
-- replaying a dead-lettered event is the one legitimate exception, gated
-- on core.event_bus.manage rather than opened up broadly.
-- ============================================================================

create or replace function core.replay_dead_letter_event(p_dead_letter_id uuid)
returns void
language plpgsql
security definer
set search_path = core, public
as $$
declare
  v_dlq core.domain_events_dead_letter%rowtype;
begin
  if not core.current_role_has_permission('core.event_bus.manage') then
    raise exception 'Missing permission: core.event_bus.manage';
  end if;

  select * into v_dlq from core.domain_events_dead_letter where id = p_dead_letter_id;

  if not found then
    raise exception 'Dead letter entry % not found.', p_dead_letter_id;
  end if;

  if v_dlq.resolved_at is not null then
    raise exception 'Dead letter entry % has already been resolved.', p_dead_letter_id;
  end if;

  update core.domain_events
  set dispatched_at = null, attempt_count = 0, next_retry_at = null
  where id = v_dlq.original_event_id;

  update core.domain_events_dead_letter
  set resolved_at = now(), resolved_by = core.current_user_id()
  where id = p_dead_letter_id;
end;
$$;

grant execute on function core.replay_dead_letter_event(uuid) to authenticated;
