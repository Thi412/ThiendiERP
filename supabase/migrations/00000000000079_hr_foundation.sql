-- ============================================================================
-- Migration 079: HR Foundation (Milestone 13).
--
-- "Employee" and "Role" already exist (core.users already carries
-- employee_code/first_name/last_name/date_of_birth/gender; core.roles +
-- core.permissions + core.role_permissions IS the Role system since
-- Phase 1) -- this milestone does not duplicate either. What's genuinely
-- new: Department (a sub-organizational unit within a Branch, not the
-- same concept as core.branches itself), Leave (request/approval), and
-- Performance (review cycles).
-- ============================================================================

create schema if not exists hr;

create table hr.departments (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references core.companies(id),
  branch_id    uuid not null references core.branches(id),
  name         text not null,
  head_user_id uuid references core.users(id),
  status       text not null default 'active' check (status in ('active', 'inactive')),

  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  created_by   uuid references core.users(id),
  updated_by   uuid references core.users(id),
  deleted_at   timestamptz,
  deleted_by   uuid references core.users(id)
);

create index idx_departments_company_branch on hr.departments (company_id, branch_id) where deleted_at is null;

create table hr.leave_requests (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references core.companies(id),
  branch_id    uuid not null references core.branches(id),
  user_id      uuid not null references core.users(id),

  leave_type   text not null check (leave_type in ('annual', 'sick', 'unpaid', 'other')),
  start_date   date not null,
  end_date     date not null,
  reason       text,
  status       text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  approved_by  uuid references core.users(id),
  approved_at  timestamptz,
  rejection_reason text,

  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  constraint leave_dates_valid check (end_date >= start_date)
);

create index idx_leave_requests_company_branch on hr.leave_requests (company_id, branch_id);
create index idx_leave_requests_user on hr.leave_requests (user_id);
create index idx_leave_requests_status on hr.leave_requests (status);

create table hr.performance_reviews (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references core.companies(id),
  branch_id     uuid not null references core.branches(id),
  user_id       uuid not null references core.users(id),
  reviewer_id   uuid not null references core.users(id),

  review_period text not null,
  rating        int check (rating >= 1 and rating <= 5),
  comments      text,
  status        text not null default 'draft' check (status in ('draft', 'submitted', 'acknowledged')),
  acknowledged_at timestamptz,

  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index idx_performance_reviews_company_branch on hr.performance_reviews (company_id, branch_id);
create index idx_performance_reviews_user on hr.performance_reviews (user_id);

-- ----------------------------------------------------------------------------
-- Grants + RLS
-- ----------------------------------------------------------------------------
grant usage on schema hr to authenticated;
grant select, insert, update on all tables in schema hr to authenticated;
alter default privileges in schema hr grant select, insert, update on tables to authenticated;

grant usage on schema hr to service_role;
grant select, insert, update on all tables in schema hr to service_role;
alter default privileges in schema hr grant select, insert, update on tables to service_role;

alter table hr.departments enable row level security;
alter table hr.leave_requests enable row level security;
alter table hr.performance_reviews enable row level security;

create policy departments_select on hr.departments for select to authenticated using (
  core.current_role_has_permission('hr.department.view')
  and deleted_at is null and company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
);
create policy departments_insert on hr.departments for insert to authenticated with check (
  core.current_role_has_permission('hr.department.create')
  and company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
);
create policy departments_update on hr.departments for update to authenticated using (
  core.current_role_has_permission('hr.department.update')
  and company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
) with check (company_id = core.current_company_id());

-- Leave: visible to the requester themselves, OR anyone holding
-- hr.leave.approve (a manager/HR reviewing requests) -- mirrors
-- activities.activities' own "assigned_to OR manage_team" ownership
-- shape.
create policy leave_requests_select on hr.leave_requests for select to authenticated using (
  company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
  and (
    user_id = core.current_user_id()
    or core.current_role_has_permission('hr.leave.approve')
  )
);
create policy leave_requests_insert on hr.leave_requests for insert to authenticated with check (
  user_id = core.current_user_id()
  and company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
);
create policy leave_requests_update on hr.leave_requests for update to authenticated using (
  company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
  and (
    (user_id = core.current_user_id())
    or core.current_role_has_permission('hr.leave.approve')
  )
) with check (company_id = core.current_company_id());

-- Performance: visible to the reviewee themselves (once submitted --
-- draft stays reviewer/manager-only), OR anyone holding
-- hr.performance.manage.
create policy performance_reviews_select on hr.performance_reviews for select to authenticated using (
  company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
  and (
    (user_id = core.current_user_id() and status <> 'draft')
    or reviewer_id = core.current_user_id()
    or core.current_role_has_permission('hr.performance.manage')
  )
);
create policy performance_reviews_insert on hr.performance_reviews for insert to authenticated with check (
  core.current_role_has_permission('hr.performance.create')
  and company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
);
create policy performance_reviews_update on hr.performance_reviews for update to authenticated using (
  company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
  and (
    reviewer_id = core.current_user_id()
    or user_id = core.current_user_id()
    or core.current_role_has_permission('hr.performance.manage')
  )
) with check (company_id = core.current_company_id());

-- ----------------------------------------------------------------------------
-- Permissions
-- ----------------------------------------------------------------------------
insert into core.permissions (code, module, action, description) values
  ('hr.department.view',   'hr', 'view',   'View Departments'),
  ('hr.department.create', 'hr', 'create', 'Create a new Department'),
  ('hr.department.update', 'hr', 'update', 'Edit a Department'),
  ('hr.leave.request',     'hr', 'create', 'Submit a Leave request for oneself'),
  ('hr.leave.approve',     'hr', 'update', 'Approve/reject Leave requests'),
  ('hr.performance.view',   'hr', 'view',   'View Performance Reviews'),
  ('hr.performance.create', 'hr', 'create', 'Create a new Performance Review'),
  ('hr.performance.manage', 'hr', 'update', 'View/manage every Performance Review in scope, not just one''s own');

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  p.code in ('hr.department.view', 'hr.department.create', 'hr.department.update',
             'hr.leave.approve', 'hr.performance.view', 'hr.performance.create', 'hr.performance.manage')
  and r.name in ('hr', 'branch_manager', 'ceo', 'super_admin');

-- Every active employee can request their own leave -- this is not a
-- manager-only action.
insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  p.code = 'hr.leave.request'
  and r.name not like 'ai_%';
