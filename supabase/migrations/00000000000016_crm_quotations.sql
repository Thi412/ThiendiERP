-- ============================================================================
-- Migration 016: crm.quotations, crm.quotation_items
-- Refs: SRS-014 (Quotation Builder & Document Engine, amended),
-- PROJECT_DOCUMENTATION.md §7 (Canonical Lead-to-Contract Lifecycle).
--
-- Version control: "never overwrite, always version" (SRS-014 §15) — a new
-- Quotation for the same Opportunity is a NEW ROW with an incremented
-- `version`, never an UPDATE to a prior version's line items. The `status`
-- field tracks THIS version's own lifecycle only.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- crm.quotations
-- ----------------------------------------------------------------------------
create table crm.quotations (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references core.companies(id),
  branch_id       uuid not null references core.branches(id),
  opportunity_id  uuid not null references crm.opportunities(id),

  version         int not null default 1,

  -- SRS-014 §amended: Draft -> Pending Approval -> Approved -> Sent -> Viewed
  -- -> Accepted, or Rejected / Expired / Cancelled. "Accepted" is the ONLY
  -- status that may prepare a Contract draft (PROJECT_DOCUMENTATION.md §7.3)
  -- — that hook is added in the Contract round, once crm.contracts exists.
  status          text not null default 'draft' check (
                    status in ('draft', 'pending_approval', 'approved', 'sent', 'viewed', 'accepted', 'rejected', 'expired', 'cancelled')
                  ),
  rejected_reason text,

  currency        text not null default 'VND',
  subtotal        numeric(14, 2) not null default 0,
  discount_percent numeric(5, 2) not null default 0 check (discount_percent between 0 and 100),
  discount_amount numeric(14, 2) not null default 0,
  tax_amount      numeric(14, 2) not null default 0,
  total_amount    numeric(14, 2) not null default 0,

  valid_until     date,

  assigned_to     uuid references core.users(id),

  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid references core.users(id),
  updated_by      uuid references core.users(id),
  deleted_at      timestamptz,
  deleted_by      uuid references core.users(id),

  unique (opportunity_id, version)
);

comment on table crm.quotations is
  'Never overwritten — a new Quotation for the same Opportunity is a new '
  'row with version + 1 (SRS-014 §15). Only status = ''accepted'' may '
  'trigger downstream automation, and even then only a draft Contract '
  '(PROJECT_DOCUMENTATION.md §7.3) — never an Invoice/Student/Immigration '
  'Case, which remain gated on Contract Signed alone.';

create index idx_quotations_opportunity on crm.quotations (opportunity_id) where deleted_at is null;
create index idx_quotations_company_branch on crm.quotations (company_id, branch_id) where deleted_at is null;
create index idx_quotations_assigned_to on crm.quotations (assigned_to) where deleted_at is null;
create index idx_quotations_status on crm.quotations (status) where deleted_at is null;

-- ----------------------------------------------------------------------------
-- crm.quotation_items
-- ----------------------------------------------------------------------------
create table crm.quotation_items (
  id            uuid primary key default gen_random_uuid(),
  quotation_id  uuid not null references crm.quotations(id) on delete cascade,

  product_name  text not null,
  description   text,
  quantity      numeric(10, 2) not null default 1 check (quantity > 0),
  unit_price    numeric(14, 2) not null check (unit_price >= 0),
  line_total    numeric(14, 2) not null,  -- computed and stored at write time (quantity * unit_price), not a generated column, so historical versions stay exact even if this changes later
  sort_order    int not null default 0,

  -- Product line "type" lets Education/Immigration later infer, from a
  -- signed Contract's line items, whether a Student and/or Immigration
  -- Case should be created — PROJECT_DOCUMENTATION.md §7.3's "if the
  -- contract's line items include an education/immigration product" check.
  product_type  text not null default 'other' check (product_type in ('education', 'immigration', 'other')),

  created_at    timestamptz not null default now()
);

create index idx_quotation_items_quotation on crm.quotation_items (quotation_id);

comment on table crm.quotation_items is
  'product_type is the field Education/Immigration will read (via the '
  'ContractSigned event payload, once Contract exists) to decide whether '
  'to create a Student and/or Immigration Case — PROJECT_DOCUMENTATION.md §7.3.';
