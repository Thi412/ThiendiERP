-- ============================================================================
-- Migration 024: finance schema — invoices, payment_schedules, payments
-- Refs: SRS-016 (Finance Module, Billing/Invoice/Payment), amended (§2, new
-- §2a Event Subscription Contract): "Finance subscribes to ContractSigned
-- and creates its own Invoice + Payment Schedule in reaction to that
-- event, using its own contract_id-keyed idempotency check."
--
-- This is the FIRST real cross-module event subscriber in the whole
-- codebase — everything the Event Bus dispatcher needs for this
-- (retry/backoff/dead-letter, all built in Phase 1) already exists; only
-- Finance's own schema and its one handler are new.
-- ============================================================================

create schema if not exists finance;

create table finance.invoices (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references core.companies(id),
  branch_id       uuid not null references core.branches(id),

  contract_id     uuid not null,      -- crm.contracts(id) — no FK across schemas by convention (module ownership boundary, PROJECT_DOCUMENTATION.md §6); enforced by application/event logic instead
  opportunity_id  uuid not null,      -- crm.opportunities(id), same reasoning

  invoice_number  text not null,
  status          text not null default 'issued' check (
                    status in ('issued', 'partially_paid', 'paid', 'overdue', 'cancelled')
                  ),
  currency        text not null default 'VND',
  total_amount    numeric(14, 2) not null,
  amount_paid     numeric(14, 2) not null default 0,

  issued_at       timestamptz not null default now(),

  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid references core.users(id),
  updated_by      uuid references core.users(id),
  deleted_at      timestamptz,
  deleted_by      uuid references core.users(id),

  unique (contract_id)  -- exactly one Invoice per signed Contract, per PROJECT_DOCUMENTATION.md §7.3
);

comment on table finance.invoices is
  'Created EXCLUSIVELY by finance.handle_contract_signed() (migration 026), '
  'in reaction to the ContractSigned domain event — never by CRM directly '
  '(PROJECT_DOCUMENTATION.md §6, §7.3). No FK to crm.contracts: Finance and '
  'CRM are separate schemas/modules by design, and cross-module references '
  'are validated by event payload logic, not a database-level FK, so '
  'neither module''s migrations ever need to know about the other''s '
  'internal structure.';

create index idx_invoices_contract on finance.invoices (contract_id) where deleted_at is null;
create index idx_invoices_opportunity on finance.invoices (opportunity_id) where deleted_at is null;
create index idx_invoices_company_branch on finance.invoices (company_id, branch_id) where deleted_at is null;
create index idx_invoices_status on finance.invoices (status) where deleted_at is null;

create table finance.payment_schedules (
  id              uuid primary key default gen_random_uuid(),
  invoice_id      uuid not null references finance.invoices(id) on delete cascade,

  installment_number int not null,
  due_date        date not null,
  amount          numeric(14, 2) not null,
  status          text not null default 'pending' check (status in ('pending', 'paid', 'overdue')),

  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  unique (invoice_id, installment_number)
);

create index idx_payment_schedules_invoice on finance.payment_schedules (invoice_id);
create index idx_payment_schedules_status on finance.payment_schedules (status);

create table finance.payments (
  id                  uuid primary key default gen_random_uuid(),
  invoice_id          uuid not null references finance.invoices(id),
  payment_schedule_id uuid references finance.payment_schedules(id),

  amount              numeric(14, 2) not null check (amount > 0),
  method              text not null default 'bank_transfer' check (
                        method in ('cash', 'bank_transfer', 'card', 'e_wallet', 'other')
                      ),
  reference           text,
  paid_at             timestamptz not null default now(),

  created_at          timestamptz not null default now(),
  created_by          uuid references core.users(id)
);

create index idx_payments_invoice on finance.payments (invoice_id);

-- Finance's own idempotency bookkeeping for events it SUBSCRIBES to
-- (PROJECT_DOCUMENTATION.md §7.4) — identical shape to core.processed_events
-- and crm.processed_events, per the documented template.
create table finance.processed_events (
  event_id         uuid not null,
  subscriber_name  text not null,
  processed_at     timestamptz not null default now(),
  primary key (event_id, subscriber_name)
);
