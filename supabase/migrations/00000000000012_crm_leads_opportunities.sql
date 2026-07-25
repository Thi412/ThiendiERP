-- ============================================================================
-- Migration 012: crm schema — leads, opportunities
-- Refs: SRS-007 (CRM Module, amended), SRS-008/009/010 (Lead screens,
-- amended), SRS-013 (Opportunity, amended), PROJECT_DOCUMENTATION.md §7
-- (Canonical Lead-to-Contract Lifecycle).
--
-- Owned exclusively by CRM (SYSTEM_ARCHITECTURE.md §6.1). Per the
-- Amendments Log: a Lead's own state machine covers qualification ONLY
-- (New -> Contacted -> Consultation -> Qualified, or Closed Lost/Archived).
-- Quotation/Negotiation/Deposit/Converted do NOT exist on Lead — those
-- belong to Opportunity/Quotation/Contract, built in later Phase 2 rounds.
-- ============================================================================

create schema if not exists crm;

-- ----------------------------------------------------------------------------
-- crm.leads
-- ----------------------------------------------------------------------------
create table crm.leads (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references core.companies(id),
  branch_id       uuid not null references core.branches(id),

  full_name       text not null,
  phone           text,
  email           text,
  source          text not null check (
                    source in ('facebook', 'tiktok', 'google', 'referral', 'walk_in', 'event', 'partner', 'other')
                  ),
  source_notes    text,

  -- Canonical Lead-only state machine (PROJECT_DOCUMENTATION.md §7.1).
  status          text not null default 'new' check (
                    status in ('new', 'contacted', 'consultation', 'qualified', 'closed_lost', 'archived')
                  ),
  closed_lost_reason text,  -- mandatory in the app layer whenever status = 'closed_lost'

  assigned_to     uuid references core.users(id),  -- RLS Layer 4 ownership column

  notes           text,

  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid references core.users(id),
  updated_by      uuid references core.users(id),
  deleted_at      timestamptz,
  deleted_by      uuid references core.users(id)
);

comment on table crm.leads is
  'Top-of-funnel qualification only (SRS-007 §5, amended). Reaching '
  '''qualified'' automatically creates exactly one crm.opportunities row — '
  'see crm.qualify_lead() below. A Lead never has more than one Opportunity '
  'created automatically (PROJECT_DOCUMENTATION.md §7.2).';

create index idx_leads_company_branch on crm.leads (company_id, branch_id) where deleted_at is null;
create index idx_leads_assigned_to on crm.leads (assigned_to) where deleted_at is null;
create index idx_leads_status on crm.leads (status) where deleted_at is null;
create index idx_leads_created_at on crm.leads (created_at desc) where deleted_at is null;

-- ----------------------------------------------------------------------------
-- crm.opportunities
-- Canonical Opportunity state machine (PROJECT_DOCUMENTATION.md §7.1,
-- SRS-013 §4 amended): Open -> Proposal -> Negotiation -> Verbal Agreement
-- -> Won, or Lost. "Qualified" is NOT an Opportunity state — an Opportunity,
-- by definition, always starts already-qualified (its Lead was Qualified
-- before this row was created).
-- ----------------------------------------------------------------------------
create table crm.opportunities (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references core.companies(id),
  branch_id       uuid not null references core.branches(id),

  lead_id         uuid references crm.leads(id),  -- nullable: a Sales Manager may open one manually against a Customer directly (§7.2)
  customer_id     uuid,  -- FK to a future crm.customers table (not yet built this round) — see note below

  name            text not null,  -- e.g. "Nguyen Van A - IELTS + Canada Study Permit"
  status          text not null default 'open' check (
                    status in ('open', 'proposal', 'negotiation', 'verbal_agreement', 'won', 'lost')
                  ),
  lost_reason     text,  -- mandatory in the app layer whenever status = 'lost'

  estimated_value numeric(14, 2),
  currency        text not null default 'VND',
  probability     int not null default 10 check (probability between 0 and 100),

  assigned_to     uuid references core.users(id),

  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid references core.users(id),
  updated_by      uuid references core.users(id),
  deleted_at      timestamptz,
  deleted_by      uuid references core.users(id)
);

comment on table crm.opportunities is
  'The deal/revenue pipeline (SRS-013, amended). Created automatically, '
  'exactly once, when a Lead reaches ''qualified'' (crm.qualify_lead() '
  'below) — or manually by a Sales Manager directly against an existing '
  'Customer for a returning Alumni (PROJECT_DOCUMENTATION.md §7.2), which '
  'this round''s minimal UI does not yet expose. customer_id has no FK '
  'constraint yet because crm.customers does not exist this round; it will '
  'gain one in the round that builds Customer 360 (SRS-012).';

create index idx_opportunities_company_branch on crm.opportunities (company_id, branch_id) where deleted_at is null;
create index idx_opportunities_assigned_to on crm.opportunities (assigned_to) where deleted_at is null;
create index idx_opportunities_status on crm.opportunities (status) where deleted_at is null;
create index idx_opportunities_lead_id on crm.opportunities (lead_id);

-- ----------------------------------------------------------------------------
-- crm.processed_events — this module's own idempotency bookkeeping table
-- for events it SUBSCRIBES to (PROJECT_DOCUMENTATION.md §7.4). CRM does not
-- yet subscribe to anything cross-module this round (it only PUBLISHES),
-- but the table is created now so the shape is established before the
-- first real subscription (e.g., a future CRM reaction to a Finance event)
-- needs it.
-- ----------------------------------------------------------------------------
create table crm.processed_events (
  event_id         uuid not null,
  subscriber_name  text not null,
  processed_at     timestamptz not null default now(),
  primary key (event_id, subscriber_name)
);
