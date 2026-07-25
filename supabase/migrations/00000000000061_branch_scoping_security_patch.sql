-- ============================================================================
-- Migration 061: SECURITY PATCH -- branch-scoping gap in core.domain_events.
--
-- CONFIRMED via live testing during Milestone 5 Phase 1 (Timeline Engine
-- architecture review): core.domain_events' SELECT policy checked only
-- company_id, never branch. A user in a different branch, holding no
-- manage_team permission, correctly could NOT see a Lead belonging to
-- another branch via crm.leads' own RLS -- but COULD read that Lead's raw
-- events directly from core.domain_events by aggregate_id, if they knew
-- or guessed the UUID. Every other RLS-covered table in this codebase
-- (crm.leads, crm.opportunities, activities.activities,
-- documents.checklist_instances) correctly enforces branch scoping;
-- core.domain_events was the one exception. Accepted as a real security
-- bug; fixed here.
--
-- THE FIX: an additive, nullable branch_id column (existing rows stay
-- NULL -- never rewritten, per the immutability requirement already
-- applied to correlation_id/actor_id in migration 00000000000055) plus an
-- updated SELECT policy requiring branch match (or NULL, for pre-patch
-- rows, or cross_branch_visible). Every event-publishing function in this
-- codebase is updated in this migration series to populate it.
-- ============================================================================

alter table core.domain_events add column branch_id uuid references core.branches(id);
create index idx_domain_events_branch on core.domain_events (branch_id) where branch_id is not null;

comment on column core.domain_events.branch_id is
  'Added in migration 00000000000061 (security patch). NULL for every '
  'event published before this migration -- not backfilled, per the '
  'immutability requirement. New events populate it; the SELECT policy '
  'treats NULL as visible (pre-patch legacy data), never as a bypass for '
  'new rows a publisher forgot to set, since every publisher in this '
  'codebase is updated in this same migration series to always supply it.';

drop policy domain_events_select on core.domain_events;

create policy domain_events_select on core.domain_events
  for select
  to authenticated
  using (
    company_id = core.current_company_id()
    and (
      branch_id is null
      or core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
  );

-- ----------------------------------------------------------------------------
-- core.publish_domain_event() -- add p_branch_id as a required parameter
-- (no default -- every caller has branch context available and is
-- updated in this migration series to supply it).
-- ----------------------------------------------------------------------------
drop function if exists core.publish_domain_event(uuid, text, text, jsonb, text, uuid, uuid, uuid);

create or replace function core.publish_domain_event(
  p_aggregate_id   uuid,
  p_aggregate_type text,
  p_event_name     text,
  p_payload        jsonb,
  p_published_by_module text,
  p_company_id     uuid,
  p_branch_id      uuid,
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
    published_by_module, company_id, branch_id, correlation_id, actor_id
  ) values (
    p_aggregate_id, p_aggregate_type, p_event_name, p_payload, v_seq,
    p_published_by_module, p_company_id, p_branch_id,
    coalesce(p_correlation_id, gen_random_uuid()),
    coalesce(p_actor_id, core.current_user_id())
  );
end;
$$;

grant execute on function core.publish_domain_event(uuid, text, text, jsonb, text, uuid, uuid, uuid, uuid) to authenticated;
grant execute on function core.publish_domain_event(uuid, text, text, jsonb, text, uuid, uuid, uuid, uuid) to service_role;
