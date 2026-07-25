-- ============================================================================
-- Migration 001: core schema — companies, branches
-- Refs: SYSTEM_ARCHITECTURE.md §6.3 (schema-per-module), SRS-004 §5–§6
--
-- NOTE ON FOREIGN KEYS: created_by/updated_by/deleted_by below reference
-- core.users(id), but core.users doesn't exist until migration 002 (users
-- itself references companies/branches). To avoid a circular dependency at
-- creation time, those columns are created here as plain UUID (no FK), and
-- the FK constraints are added in migration 002 once core.users exists.
-- ============================================================================

create schema if not exists core;

-- ----------------------------------------------------------------------------
-- core.companies
-- Tenant root. Every business table across every module schema carries
-- company_id — this is RLS Layer 1 (Tenant isolation), PROJECT_DOCUMENTATION.md §9.
-- ----------------------------------------------------------------------------
create table core.companies (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  tax_code      text,
  phone         text,
  email         text,
  logo_url      text,
  website       text,
  address       text,
  country       text,
  status        text not null default 'active' check (status in ('active', 'inactive')),

  -- Required audit fields — SRS-004 §4, amended to match DATABASE_GUIDELINES.md exactly.
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid,
  updated_by    uuid,
  deleted_at    timestamptz,
  deleted_by    uuid
);

comment on table core.companies is
  'Tenant root (SRS-004 §5). One row per legal entity operating on Thiên Di OS. '
  'Multi-company/SaaS support (roadmap long-term goal) is designed for from '
  'Phase 1 by having every business table reference company_id, per '
  'SYSTEM_ARCHITECTURE.md §9 Layer 1.';

-- ----------------------------------------------------------------------------
-- core.branches
-- RLS Layer 2 (Branch isolation), PROJECT_DOCUMENTATION.md §9.
-- ----------------------------------------------------------------------------
create table core.branches (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references core.companies(id),
  name          text not null,
  code          text,
  address       text,
  country       text,
  status        text not null default 'active' check (status in ('active', 'inactive')),

  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid,
  updated_by    uuid,
  deleted_at    timestamptz,
  deleted_by    uuid
);

comment on table core.branches is
  'Branch/location under a company (e.g., Can Tho, HCM, Ha Noi, Malaysia — '
  'SRS-004 §6). RLS Layer 2 boundary. A role with core.roles.cross_branch_visible '
  '= true (CEO, Super Admin) bypasses this layer — see migration 007.';

create index idx_branches_company_id on core.branches (company_id) where deleted_at is null;
