-- ============================================================================
-- Migration 033: immigration schema — cases
-- Refs: SRS-020 (Immigration Case Management) §3.1 Event Subscription
-- Contract: "Subscribes to ContractSigned. On receipt: inspect the event's
-- line items; if none are immigration/visa products, no-op... Otherwise,
-- if no Immigration Case already exists for this contract_id, create
-- exactly one Immigration Case."
--
-- Third real cross-module event subscriber (after Finance, Education),
-- following the exact same shape as both: own schema, own processed_events
-- idempotency table, a SECURITY DEFINER handler grantable only to
-- service_role, registered as a third entry in the Event Bus dispatcher's
-- ContractSigned array — never a new mechanism, never touching Finance's
-- or Education's entries.
-- ============================================================================

create schema if not exists immigration;

create table immigration.cases (
  id                uuid primary key default gen_random_uuid(),
  company_id        uuid not null references core.companies(id),
  branch_id         uuid not null references core.branches(id),

  contract_id       uuid not null,      -- crm.contracts(id) — no cross-schema FK, same reasoning as finance.invoices/education.students (PROJECT_DOCUMENTATION.md §6)
  opportunity_id    uuid not null,

  case_number       text not null,
  applicant_name    text not null,
  applicant_email   text,
  applicant_phone   text,

  -- Canonical Case lifecycle (SRS-020 §4): Case Opened -> Document
  -- Collection -> Application Submitted -> Medical -> Biometric ->
  -- Embassy Review -> Visa Approved/Rejected -> Departure Arranged ->
  -- Completed. This round's handler only ever creates a case in
  -- 'case_opened' — every later transition is SRS-020's own future round
  -- (document checklist, medical/biometric tracking, embassy workflow),
  -- not built here, matching the "schema ahead of UI" pattern already used
  -- for Quotation/Contract's not-yet-wired statuses.
  status            text not null default 'case_opened' check (
                      status in (
                        'case_opened', 'document_collection', 'application_submitted',
                        'medical', 'biometric', 'embassy_review',
                        'visa_approved', 'visa_rejected', 'departure_arranged', 'completed',
                        'on_hold', 'cancelled', 'withdrawn'
                      )
                    ),

  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  created_by        uuid references core.users(id),
  updated_by        uuid references core.users(id),
  deleted_at        timestamptz,
  deleted_by        uuid references core.users(id),

  unique (contract_id)  -- exactly one Immigration Case per signed Contract with an immigration line item, per PROJECT_DOCUMENTATION.md §7.3
);

comment on table immigration.cases is
  'Created EXCLUSIVELY by immigration.handle_contract_signed() (migration '
  '035), in reaction to ContractSigned — never by CRM directly '
  '(PROJECT_DOCUMENTATION.md §6, §7.3). Document checklist, medical/'
  'biometric tracking, and embassy status (SRS-020 §7-§9) are future work; '
  'this round only proves the creation trigger.';

create index idx_cases_contract on immigration.cases (contract_id) where deleted_at is null;
create index idx_cases_company_branch on immigration.cases (company_id, branch_id) where deleted_at is null;
create index idx_cases_status on immigration.cases (status) where deleted_at is null;

-- Immigration's own idempotency bookkeeping for events it SUBSCRIBES to
-- (PROJECT_DOCUMENTATION.md §7.4) — identical shape to
-- core/crm/finance/education's processed_events tables.
create table immigration.processed_events (
  event_id         uuid not null,
  subscriber_name  text not null,
  processed_at     timestamptz not null default now(),
  primary key (event_id, subscriber_name)
);
