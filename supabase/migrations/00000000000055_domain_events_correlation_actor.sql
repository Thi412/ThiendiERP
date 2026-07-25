-- ============================================================================
-- Migration 055: Event Bus foundation for the CRM Core phase's event-sourced
-- Opportunity Timeline (approved architecture decision).
--
-- Adds `correlation_id` and `actor_id` to core.domain_events — both
-- NULLABLE, and both left NULL on every event published before this
-- migration. This is an additive, non-breaking schema change:
--   - Events are immutable (a stated requirement) — existing rows are
--     never rewritten to backfill these columns.
--   - No existing event-publishing code (ContractSigned, ChecklistCompleted,
--     LeadQualified, and every Finance/Education/Immigration/Checklist
--     Engine handler) is touched by this migration or by this phase's
--     work. The Document Checklist Engine is explicitly frozen; Contract
--     Lifecycle is explicitly out of scope for this phase. Their events
--     simply have correlation_id/actor_id = NULL, which is the correct,
--     honest state for events published before this convention existed —
--     not something later work should try to reconstruct or infer.
--   - Every NEW event this phase publishes (Milestones 2-4) populates both
--     fields via core.publish_domain_event() below.
--
-- `actor_id` — who performed the action (core.current_user_id() at publish
-- time). `correlation_id` — groups events that are causally part of the
-- same business transaction/user action; defaults to a fresh UUID (making
-- the event self-correlating) when the caller doesn't have a reason to
-- link it to a broader chain, but can be threaded through explicitly by a
-- caller that publishes multiple related events in one function call.
-- ============================================================================

alter table core.domain_events add column correlation_id uuid;
alter table core.domain_events add column actor_id uuid references core.users(id);

create index idx_domain_events_correlation on core.domain_events (correlation_id) where correlation_id is not null;
create index idx_domain_events_actor on core.domain_events (actor_id) where actor_id is not null;

comment on column core.domain_events.correlation_id is
  'Groups events causally part of the same business transaction/user action. '
  'NULL for every event published before migration 00000000000055 — not '
  'backfilled, per the immutability requirement.';
comment on column core.domain_events.actor_id is
  'core.users.id of who performed the action that published this event. '
  'NULL for every event published before migration 00000000000055, and for '
  'any future system/service-role-originated event where there is no human '
  'actor (e.g. a scheduled job) — this is a legitimate NULL, not a gap.';

-- ----------------------------------------------------------------------------
-- core.publish_domain_event() — the shared helper new event-publishing code
-- in this phase (and, by choice, any future code) uses, instead of each
-- function hand-rolling its own sequence_number computation and INSERT (the
-- pattern every existing publisher in this codebase uses today). Centralizes:
--   - sequence_number computation (identical logic already duplicated six
--     times across this codebase - crm.qualify_lead(), crm.mark_contract_signed(),
--     documents.verify_checklist_item(), and three module handle_contract_signed()s)
--   - correlation_id defaulting (fresh UUID if the caller doesn't supply one)
--   - actor_id defaulting (core.current_user_id() if the caller doesn't
--     supply one - allows a service-role caller to pass NULL explicitly
--     for a system-originated event)
--
-- SECURITY INVOKER — runs as whichever function calls it, inheriting that
-- caller's own already-established trust level (this function performs no
-- privileged action of its own beyond an INSERT already governed by
-- core.domain_events' existing `domain_events_insert` RLS policy).
-- Existing publishers are NOT retrofitted to call this in this migration —
-- see the header comment. This is available for them to adopt later, at
-- the team's discretion, not required by this migration.
-- ----------------------------------------------------------------------------
drop function if exists core.publish_domain_event(uuid, text, text, jsonb, text, uuid, uuid, uuid);

create or replace function core.publish_domain_event(
  p_aggregate_id   uuid,
  p_aggregate_type text,
  p_event_name     text,
  p_payload        jsonb,
  p_published_by_module text,
  p_company_id     uuid,
  p_correlation_id uuid default null,
  p_actor_id       uuid default null
)
returns void
language plpgsql
security invoker
set search_path = core, public
as $$
declare
  v_seq bigint;
begin
  select coalesce(max(sequence_number), 0) + 1 into v_seq
  from core.domain_events where aggregate_id = p_aggregate_id;

  insert into core.domain_events (
    aggregate_id, aggregate_type, event_name, payload, sequence_number,
    published_by_module, company_id, correlation_id, actor_id
  ) values (
    p_aggregate_id, p_aggregate_type, p_event_name, p_payload, v_seq,
    p_published_by_module, p_company_id,
    coalesce(p_correlation_id, gen_random_uuid()),
    coalesce(p_actor_id, core.current_user_id())
  );
  -- Deliberately no RETURNING: core.domain_events has no SELECT policy for
  -- `authenticated` (write-only from the application's perspective, by
  -- design — only service_role/the Event Bus dispatcher reads events back
  -- today). RETURNING implicitly re-reads the inserted row, which RLS
  -- blocks for a role with no SELECT policy — discovered as a real bug
  -- while testing this function (it failed with a misleadingly-generic
  -- "row violates row-level security policy" error that was actually
  -- about the RETURNING re-read, not the INSERT itself, which succeeds
  -- fine on its own). No existing event publisher in this codebase uses
  -- RETURNING for this same reason; this function now matches that
  -- established, correct convention instead of being the first to break it.
end;
$$;

grant execute on function core.publish_domain_event(uuid, text, text, jsonb, text, uuid, uuid, uuid) to authenticated;
grant execute on function core.publish_domain_event(uuid, text, text, jsonb, text, uuid, uuid, uuid) to service_role;
