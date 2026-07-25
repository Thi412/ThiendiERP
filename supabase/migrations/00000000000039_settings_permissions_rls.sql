-- ============================================================================
-- Migration 039: the rest of SRS-024 — permissions + RLS for Branch CRUD,
-- Event Bus Dead Letter Queue review, and role/permission-matrix editing.
--
-- core.settings.manage (migration 009) already gates the AI routing config
-- screen (it edits a row in core.settings) — no new permission needed there.
-- ============================================================================

insert into core.permissions (code, module, action, description) values
  ('core.branches.manage',  'core', 'update', 'Create/edit Branches and edit Company info'),
  ('core.event_bus.manage', 'core', 'view',   'View the Event Bus Dead Letter Queue and replay failed events'),
  ('core.roles.manage',     'core', 'update', 'Edit which permissions each role holds');

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  p.code in ('core.branches.manage', 'core.event_bus.manage', 'core.roles.manage')
  and r.name in ('ceo', 'super_admin');

-- ----------------------------------------------------------------------------
-- core.branches — add INSERT/UPDATE (SELECT already exists, migration 008).
-- ----------------------------------------------------------------------------
create policy branches_insert on core.branches
  for insert
  to authenticated
  with check (
    core.current_role_has_permission('core.branches.manage')
    and company_id = core.current_company_id()
  );

create policy branches_update on core.branches
  for update
  to authenticated
  using (
    core.current_role_has_permission('core.branches.manage')
    and company_id = core.current_company_id()
  )
  with check (company_id = core.current_company_id());

-- ----------------------------------------------------------------------------
-- core.companies — add UPDATE only (creating a new Company is a
-- multi-tenant bootstrap concern out of scope this round — SELECT already
-- exists, migration 008).
-- ----------------------------------------------------------------------------
create policy companies_update on core.companies
  for update
  to authenticated
  using (
    core.current_role_has_permission('core.branches.manage')
    and id = core.current_company_id()
  )
  with check (id = core.current_company_id());

-- ----------------------------------------------------------------------------
-- core.domain_events_dead_letter — previously reachable only via the
-- service-role client (SYSTEM_ARCHITECTURE.md §8.1's original design,
-- Phase 1). SRS-024 §9 always intended a real review screen for it; this
-- is that screen's read path. Replaying (migration 040) remains a
-- SECURITY DEFINER function, not a direct client write, since a replay
-- must also reset the ORIGINAL domain_events row — a single UPDATE from
-- the client could not safely do both in one atomic step.
-- ----------------------------------------------------------------------------
create policy domain_events_dead_letter_select on core.domain_events_dead_letter
  for select
  to authenticated
  using (core.current_role_has_permission('core.event_bus.manage'));

-- ----------------------------------------------------------------------------
-- core.role_permissions — add INSERT/DELETE (SELECT already exists,
-- migration 008). This is the literal implementation of SRS-003's own
-- architectural note: "store permissions in the database... adding a new
-- role or changing a permission does not require a code deployment."
-- ----------------------------------------------------------------------------
create policy role_permissions_insert on core.role_permissions
  for insert
  to authenticated
  with check (core.current_role_has_permission('core.roles.manage'));

create policy role_permissions_delete on core.role_permissions
  for delete
  to authenticated
  using (core.current_role_has_permission('core.roles.manage'));

grant delete on core.role_permissions to authenticated;
