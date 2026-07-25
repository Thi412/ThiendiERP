-- ============================================================================
-- Migration 059: Activities & Tasks (CRM Core phase, Milestone 4).
-- Refs: the approved architecture decision opening this milestone —
-- "one polymorphic model... consistent with the Checklist Engine...
-- reusable across Lead, Opportunity, Student, Immigration Case, Employee,
-- Partner, Future modules. No duplicated LeadActivity/OpportunityActivity
-- tables."
--
-- SCHEMA CHOICE: a dedicated `activities` schema, not `crm.activities` —
-- mirroring `documents` (the Document Checklist Engine's own schema)
-- exactly. Both are shared Core services other modules call into, never
-- owned by any single business module (PROJECT_DOCUMENTATION.md section 6).
-- This round only wires up Lead and Opportunity (CRM Core's own scope),
-- but the schema itself is generic from day one, same as `documents` was
-- generic from day one and only had Immigration wired up initially, with
-- Education added later with ZERO engine changes — the proof this
-- pattern generalizes cleanly, now applied to a second engine.
--
-- `owner_type` is plain `text` with NO CHECK constraint restricting its
-- values (verified against documents.checklist_instances' own identical
-- column before writing this) — a future module (Student, Immigration
-- Case, Employee, Partner) needs zero migration to start using this
-- table, exactly like documents.checklist_instances required none when
-- Education adopted it after Immigration.
-- ============================================================================

create schema if not exists activities;

create table activities.activities (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references core.companies(id),
  branch_id     uuid not null references core.branches(id),

  owner_type    text not null,
  owner_id      uuid not null,

  activity_type text not null check (activity_type in ('call', 'email', 'meeting', 'follow_up', 'note', 'task')),
  subject       text not null,
  description   text,
  due_at        timestamptz,

  status        text not null default 'pending' check (status in ('pending', 'completed', 'cancelled')),
  assigned_to   uuid references core.users(id),

  completed_at  timestamptz,
  completed_by  uuid references core.users(id),
  cancelled_reason text,

  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid references core.users(id),
  updated_by    uuid references core.users(id),
  deleted_at    timestamptz,
  deleted_by    uuid references core.users(id)
);

comment on table activities.activities is
  'Generic Activities & Tasks — SRS-026 sibling engine. Owner-polymorphic '
  '(owner_type/owner_id), no cross-schema FK, no CHECK constraint on '
  'owner_type — any current or future module can attach activities to its '
  'own records without a migration, mirroring documents.checklist_instances.';

create index idx_activities_owner on activities.activities (owner_type, owner_id) where deleted_at is null;
create index idx_activities_company_branch on activities.activities (company_id, branch_id) where deleted_at is null;
create index idx_activities_assigned_to on activities.activities (assigned_to) where deleted_at is null;
create index idx_activities_status on activities.activities (status) where deleted_at is null;
create index idx_activities_due_at on activities.activities (due_at) where deleted_at is null and status = 'pending';

-- ----------------------------------------------------------------------------
-- Grants + RLS — four-layer strategy (PROJECT_DOCUMENTATION.md section 9),
-- identical shape to crm.leads/crm.opportunities: Company -> Branch ->
-- Role (activities.activity.view) -> Ownership (assigned_to, or
-- activities.activity.manage_team for a manager's whole branch).
-- service_role grants included from the start.
-- ----------------------------------------------------------------------------
grant usage on schema activities to authenticated;
grant select, insert, update on all tables in schema activities to authenticated;
alter default privileges in schema activities grant select, insert, update on tables to authenticated;

grant usage on schema activities to service_role;
grant select, insert, update on all tables in schema activities to service_role;
alter default privileges in schema activities grant select, insert, update on tables to service_role;

alter table activities.activities enable row level security;

create policy activities_select on activities.activities
  for select
  to authenticated
  using (
    core.current_role_has_permission('activities.activity.view')
    and deleted_at is null
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
    and (
      assigned_to = core.current_user_id()
      or core.current_role_has_permission('activities.activity.manage_team')
    )
  );

create policy activities_insert on activities.activities
  for insert
  to authenticated
  with check (
    core.current_role_has_permission('activities.activity.create')
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
  );

create policy activities_update on activities.activities
  for update
  to authenticated
  using (
    company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
    and (
      assigned_to = core.current_user_id()
      or core.current_role_has_permission('activities.activity.manage_team')
    )
  )
  with check (company_id = core.current_company_id());
