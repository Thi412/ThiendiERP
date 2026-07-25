-- ============================================================================
-- Migration 020: crm.contracts, crm.contract_items
-- Refs: SRS-015 (Contract Lifecycle Management, amended),
-- PROJECT_DOCUMENTATION.md §7 (Canonical Lead-to-Contract Lifecycle), §7.3
-- (Automation Rules — Contract Signed is the SOLE trigger for downstream
-- Invoice/Student/Immigration Case creation, via the ContractSigned event;
-- CRM itself never creates those records).
--
-- One Contract per Opportunity (unique constraint below) — matches the
-- "upsert, never duplicate" rule for OpportunityWon/QuotationAccepted
-- draft preparation (PROJECT_DOCUMENTATION.md §7.3). A real amendment
-- workflow after signing (contract_amendments) is future work, not this
-- round.
-- ============================================================================

create table crm.contracts (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references core.companies(id),
  branch_id       uuid not null references core.branches(id),
  opportunity_id  uuid not null references crm.opportunities(id),

  contract_number text, -- assigned when first sent (send_contract()), null while still draft

  -- Canonical Contract lifecycle (SRS-015, amended). This round implements
  -- transitions through draft -> pending_approval -> approved -> sent ->
  -- signed. Active/Completed/Expired/Cancelled/Terminated exist in the
  -- schema (so nothing needs a migration later to support them) but have
  -- no action wired up yet — same "schema ahead of UI" pattern already
  -- used for Quotation's pending_approval/approved.
  status          text not null default 'draft' check (
                    status in ('draft', 'internal_review', 'pending_approval', 'approved', 'sent', 'viewed', 'signed', 'active', 'completed', 'expired', 'cancelled', 'terminated')
                  ),

  currency        text not null default 'VND',
  total_value     numeric(14, 2) not null default 0,

  signed_at       timestamptz,
  signed_by_name  text, -- customer's signed name — a real e-signature integration is SRS-025 §8's future work

  assigned_to     uuid references core.users(id),

  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid references core.users(id),
  updated_by      uuid references core.users(id),
  deleted_at      timestamptz,
  deleted_by      uuid references core.users(id),

  unique (opportunity_id)
);

comment on table crm.contracts is
  'Exactly one Contract per Opportunity, upserted by crm.upsert_draft_contract() '
  '(migration 022) — never inserted directly. Contract Signed '
  '(crm.mark_contract_signed()) is the SOLE trigger for downstream Invoice/'
  'Student/Immigration Case creation, via the ContractSigned domain event — '
  'CRM never creates those records itself (PROJECT_DOCUMENTATION.md §7.3, §6).';

create index idx_contracts_opportunity on crm.contracts (opportunity_id) where deleted_at is null;
create index idx_contracts_company_branch on crm.contracts (company_id, branch_id) where deleted_at is null;
create index idx_contracts_assigned_to on crm.contracts (assigned_to) where deleted_at is null;
create index idx_contracts_status on crm.contracts (status) where deleted_at is null;

create table crm.contract_items (
  id            uuid primary key default gen_random_uuid(),
  contract_id   uuid not null references crm.contracts(id) on delete cascade,

  product_name  text not null,
  description   text,
  quantity      numeric(10, 2) not null default 1 check (quantity > 0),
  unit_price    numeric(14, 2) not null check (unit_price >= 0),
  line_total    numeric(14, 2) not null,

  -- The exact field Education/Immigration will read from the
  -- ContractSigned event payload (PROJECT_DOCUMENTATION.md §7.3) once
  -- those modules exist — "if the contract's line items include an
  -- education/immigration product." Copied from the accepted Quotation's
  -- items when the draft is first upserted.
  product_type  text not null default 'other' check (product_type in ('education', 'immigration', 'other')),

  sort_order    int not null default 0,
  created_at    timestamptz not null default now()
);

create index idx_contract_items_contract on crm.contract_items (contract_id);
