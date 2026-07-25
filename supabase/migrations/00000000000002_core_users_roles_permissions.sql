-- ============================================================================
-- Migration 002: core.roles, core.permissions, core.role_permissions, core.users
-- Refs: SRS-003 (canonical role source of truth), SRS-004 §7–§9, §4
--
-- Per SRS-003's own architectural note: "Do not hard-code permissions in
-- code. Store them in the database (roles, permissions, role_permissions)."
-- This migration is the schema for that; migration 009 seeds the actual
-- canonical role list from SRS-003 as data.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- core.roles
-- ----------------------------------------------------------------------------
create table core.roles (
  id                    uuid primary key default gen_random_uuid(),
  name                  text not null unique,       -- machine key, e.g. 'ceo', 'sales_consultant'
  display_name          text not null,               -- human label, e.g. 'CEO', 'Sales Consultant'
  description           text,
  is_system_role        boolean not null default true,   -- seeded per SRS-003 vs. a future custom role
  is_ai_actor           boolean not null default false,  -- true for AI Sales/AI Visa/etc. (SRS-003 "AI Users")

  -- RLS Layer 2 exception flag — PROJECT_DOCUMENTATION.md §9.
  -- CEO and Super Admin are cross-branch by default (per SRS-003); every
  -- other role defaults to false and can only be changed via Settings
  -- (SRS-024), never hard-coded in application logic.
  cross_branch_visible  boolean not null default false,

  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  created_by            uuid,
  updated_by            uuid,
  deleted_at            timestamptz,
  deleted_by            uuid
);

comment on table core.roles is
  'Canonical role source of truth is SRS-003. This table is seeded from '
  'that document (migration 009) — no other document, and no application '
  'code, should define its own role list.';

-- ----------------------------------------------------------------------------
-- core.permissions
-- ----------------------------------------------------------------------------
create table core.permissions (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique,   -- e.g. 'crm.lead.view', 'finance.invoice.export'
  module        text not null,          -- e.g. 'crm','finance','education' — for Settings UI grouping (SRS-024)
  action        text not null check (action in ('view', 'create', 'update', 'delete', 'export', 'approve')),
  description   text,

  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on table core.permissions is
  'Six permission types per SRS-003 §3: View, Create, Update, Delete '
  '(always soft/archive), Export, Approve.';

-- ----------------------------------------------------------------------------
-- core.role_permissions
-- ----------------------------------------------------------------------------
create table core.role_permissions (
  id             uuid primary key default gen_random_uuid(),
  role_id        uuid not null references core.roles(id),
  permission_id  uuid not null references core.permissions(id),

  created_at     timestamptz not null default now(),
  created_by     uuid,

  unique (role_id, permission_id)
);

create index idx_role_permissions_role_id on core.role_permissions (role_id);

-- ----------------------------------------------------------------------------
-- core.users
-- Extends Supabase Auth's own auth.users via auth_id — this table is
-- profile/business data only, never credential data (SRS-004 §4).
-- ----------------------------------------------------------------------------
create table core.users (
  id              uuid primary key default gen_random_uuid(),
  auth_id         uuid not null unique references auth.users(id) on delete cascade,

  employee_code   text,
  first_name      text,
  last_name       text,
  full_name       text,
  email           text not null,
  phone           text,
  avatar_url      text,
  date_of_birth   date,
  gender          text,

  role_id         uuid references core.roles(id),
  branch_id       uuid references core.branches(id),
  company_id      uuid not null references core.companies(id),

  status          text not null default 'active' check (status in ('active', 'inactive', 'suspended')),

  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid,
  updated_by      uuid,
  deleted_at      timestamptz,
  deleted_by      uuid
);

comment on table core.users is
  'Profile/business data for every internal + external user, per SRS-004 §4. '
  'Password/credential data lives exclusively in Supabase-managed auth.users; '
  'this table never duplicates it.';

-- Indexes per SRS-004 §27 ("email, phone, employee_code, status, branch_id").
create index idx_users_email on core.users (email) where deleted_at is null;
create index idx_users_phone on core.users (phone) where deleted_at is null;
create index idx_users_employee_code on core.users (employee_code) where deleted_at is null;
create index idx_users_company_id on core.users (company_id) where deleted_at is null;
create index idx_users_branch_id on core.users (branch_id) where deleted_at is null;
create index idx_users_role_id on core.users (role_id) where deleted_at is null;

-- ----------------------------------------------------------------------------
-- Now that core.users exists, backfill the deferred FK constraints from
-- migration 001 (companies/branches audit columns) and this migration's own
-- roles/permissions audit columns.
-- ----------------------------------------------------------------------------
alter table core.companies
  add constraint fk_companies_created_by foreign key (created_by) references core.users(id),
  add constraint fk_companies_updated_by foreign key (updated_by) references core.users(id),
  add constraint fk_companies_deleted_by foreign key (deleted_by) references core.users(id);

alter table core.branches
  add constraint fk_branches_created_by foreign key (created_by) references core.users(id),
  add constraint fk_branches_updated_by foreign key (updated_by) references core.users(id),
  add constraint fk_branches_deleted_by foreign key (deleted_by) references core.users(id);

alter table core.roles
  add constraint fk_roles_created_by foreign key (created_by) references core.users(id),
  add constraint fk_roles_updated_by foreign key (updated_by) references core.users(id),
  add constraint fk_roles_deleted_by foreign key (deleted_by) references core.users(id);

alter table core.role_permissions
  add constraint fk_role_permissions_created_by foreign key (created_by) references core.users(id);

alter table core.users
  add constraint fk_users_created_by foreign key (created_by) references core.users(id),
  add constraint fk_users_updated_by foreign key (updated_by) references core.users(id),
  add constraint fk_users_deleted_by foreign key (deleted_by) references core.users(id);

-- ----------------------------------------------------------------------------
-- Trigger: auto-create a core.users stub whenever a new Supabase Auth user
-- is created. This is the ONLY path that inserts into core.users — there is
-- deliberately no client-facing INSERT policy for regular users (see
-- migration 008). company_id/branch_id/role_id start null and must be
-- assigned by an admin (Workstream D's minimal admin screen) before the new
-- user can pass RLS on most other tables.
-- ----------------------------------------------------------------------------
create or replace function core.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = core, public
as $$
declare
  v_default_company_id uuid;
begin
  -- Phase 1 has exactly one seeded company (see migration 009). Later,
  -- multi-company sign-up flows will pass company_id explicitly instead of
  -- relying on this fallback.
  select id into v_default_company_id from core.companies order by created_at asc limit 1;

  insert into core.users (auth_id, email, company_id, status)
  values (new.id, new.email, v_default_company_id, 'inactive');

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function core.handle_new_auth_user();
