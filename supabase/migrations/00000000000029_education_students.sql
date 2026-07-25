-- ============================================================================
-- Migration 029: education schema — students, enrollments
-- Refs: SRS-017 (Student Information System, amended §2/§2a Event
-- Subscription Contract): "Education subscribes to ContractSigned and,
-- only if the contract's line items include at least one education
-- product, creates its own Student record and initiates Enrollment."
--
-- Second real cross-module event subscriber (after Finance), following the
-- exact same shape: its own schema, its own processed_events idempotency
-- table, a SECURITY DEFINER handler function grantable only to
-- service_role, registered as a second entry in the Event Bus dispatcher's
-- ContractSigned array (supabase/functions/event-dispatcher/index.ts) —
-- never a new mechanism.
-- ============================================================================

create schema if not exists education;

create table education.students (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references core.companies(id),
  branch_id       uuid not null references core.branches(id),

  contract_id     uuid not null,      -- crm.contracts(id) — no cross-schema FK, same reasoning as finance.invoices (PROJECT_DOCUMENTATION.md §6)
  opportunity_id  uuid not null,

  student_code    text not null,
  full_name       text not null,
  email           text,
  phone           text,

  status          text not null default 'enrolled' check (
                    status in ('enrolled', 'active', 'completed', 'withdrawn')
                  ),
  enrolled_at     timestamptz not null default now(),

  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid references core.users(id),
  updated_by      uuid references core.users(id),
  deleted_at      timestamptz,
  deleted_by      uuid references core.users(id),

  unique (contract_id)  -- exactly one Student record per signed Contract with an education line item, per PROJECT_DOCUMENTATION.md §7.3
);

comment on table education.students is
  'Created EXCLUSIVELY by education.handle_contract_signed() (migration 031), '
  'in reaction to ContractSigned — never by CRM directly '
  '(PROJECT_DOCUMENTATION.md §6, §7.3). A returning student with a second '
  'signed Contract does not get a second Student row in the general case — '
  'that reconciliation (matching by email/phone to an existing Student) is '
  'noted as future work in migration 031''s handler, since crm.customers '
  'does not exist yet to make that matching reliable.';

create index idx_students_contract on education.students (contract_id) where deleted_at is null;
create index idx_students_company_branch on education.students (company_id, branch_id) where deleted_at is null;
create index idx_students_status on education.students (status) where deleted_at is null;

create table education.enrollments (
  id              uuid primary key default gen_random_uuid(),
  student_id      uuid not null references education.students(id) on delete cascade,

  course_name     text not null,  -- copied from the Contract line item's product_name
  status          text not null default 'enrolled' check (status in ('enrolled', 'in_progress', 'completed', 'withdrawn')),

  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on table education.enrollments is
  'One row per education-type Contract line item (SRS-017 §2a: "one Student '
  'record and one Enrollment per education line item"). A real course '
  'catalog (SRS-018) linking to actual class schedules is future work — '
  'course_name here is just the free-text product name from the Contract.';

create index idx_enrollments_student on education.enrollments (student_id);

-- Education's own idempotency bookkeeping for events it SUBSCRIBES to
-- (PROJECT_DOCUMENTATION.md §7.4) — identical shape to core/crm/finance's
-- processed_events tables.
create table education.processed_events (
  event_id         uuid not null,
  subscriber_name  text not null,
  processed_at     timestamptz not null default now(),
  primary key (event_id, subscriber_name)
);
