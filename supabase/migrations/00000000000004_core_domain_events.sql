-- ============================================================================
-- Migration 004: Event Bus — core.domain_events, core.domain_events_dead_letter
-- Refs: PROJECT_DOCUMENTATION.md §8 (Event Bus Specification), Phase 1
-- Implementation Plan Workstream H.
--
-- Implements the transactional outbox pattern: any module, in the SAME
-- transaction as a state change, inserts a row here. A separate dispatcher
-- (Edge Function, built in application code, not in this migration) reads
-- undelivered rows and invokes subscribers, retrying with backoff before
-- landing failed events in the dead-letter table.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- core.domain_events
-- ----------------------------------------------------------------------------
create table core.domain_events (
  id                   uuid primary key default gen_random_uuid(),  -- this IS the event_id
  aggregate_id         uuid not null,
  aggregate_type       text not null,     -- e.g. 'lead', 'opportunity', 'contract', 'user_role_assignment'
  event_name           text not null,     -- MUST match the Event Catalog, PROJECT_DOCUMENTATION.md §8.2 exactly
  payload              jsonb not null,

  -- Ordering guarantee scope: PROJECT_DOCUMENTATION.md §8.1 — ordering is
  -- guaranteed only within a single aggregate_id, via this monotonic counter.
  -- There is deliberately no unique global sequence.
  sequence_number      bigint not null,

  published_by_module  text not null,     -- e.g. 'crm', 'core' (Phase 1 test events)
  company_id           uuid references core.companies(id),

  created_at           timestamptz not null default now(),
  dispatched_at        timestamptz,       -- set once every subscriber has processed it (or it's moved to DLQ)
  attempt_count         int not null default 0,
  next_retry_at         timestamptz,

  unique (aggregate_id, sequence_number)
);

create index idx_domain_events_undispatched
  on core.domain_events (created_at)
  where dispatched_at is null;

create index idx_domain_events_aggregate
  on core.domain_events (aggregate_id, sequence_number);

comment on table core.domain_events is
  'Transactional outbox — PROJECT_DOCUMENTATION.md §8.1. Any module inserts '
  'here in the same DB transaction as its own state change. At-least-once '
  'delivery; subscribers MUST be idempotent (see each module''s own '
  'processed_events table, §7.4) — this table does not deduplicate for them.';

-- ----------------------------------------------------------------------------
-- core.domain_events_dead_letter
-- ----------------------------------------------------------------------------
create table core.domain_events_dead_letter (
  id                 uuid primary key default gen_random_uuid(),
  original_event_id  uuid not null references core.domain_events(id),
  aggregate_id       uuid not null,
  event_name         text not null,
  payload            jsonb not null,
  failure_reason     text,
  attempt_count      int not null,

  created_at         timestamptz not null default now(),
  resolved_at        timestamptz,
  resolved_by        uuid references core.users(id)
);

comment on table core.domain_events_dead_letter is
  'Landing zone after the retry schedule in PROJECT_DOCUMENTATION.md §8.1 '
  '(1min/5min/30min/2hr/12hr, 5 attempts) is exhausted. Reviewed/replayed via '
  'the Settings module''s Dead Letter Queue screen (SRS-024 §9) once that '
  'exists; Phase 1 only needs this table to be queryable.';

-- ----------------------------------------------------------------------------
-- Per-module idempotency table TEMPLATE (documented here, not created for
-- modules that don't exist yet — see Phase 1 Plan, Workstream B). When a
-- later phase creates e.g. finance.processed_events, it must have this exact
-- shape:
--
--   create table <module>.processed_events (
--     event_id         uuid not null,
--     subscriber_name  text not null,
--     processed_at     timestamptz not null default now(),
--     primary key (event_id, subscriber_name)
--   );
--
-- This is what PROJECT_DOCUMENTATION.md §7.4 idempotency checks are run
-- against: "has subscriber_name already processed event_id? if so, no-op."
-- ----------------------------------------------------------------------------

-- Phase 1's own pilot subscriber (Workstream H) lives in the core schema
-- since it has no owning business module yet.
create table core.processed_events (
  event_id         uuid not null,
  subscriber_name  text not null,
  processed_at     timestamptz not null default now(),
  primary key (event_id, subscriber_name)
);
