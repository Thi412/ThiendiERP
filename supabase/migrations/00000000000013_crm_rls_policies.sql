-- ============================================================================
-- Migration 013: RLS policies + schema grants for crm.leads, crm.opportunities
-- Refs: PROJECT_DOCUMENTATION.md §9 (canonical four-layer RLS strategy).
-- Follows the exact pattern piloted on core.users (migration 008) and the
-- grant lesson learned in migration 011 — applied here from the start
-- instead of being discovered the hard way again.
-- ============================================================================

grant usage on schema crm to authenticated;
grant select, insert, update on all tables in schema crm to authenticated;
alter default privileges in schema crm grant select, insert, update on tables to authenticated;

alter table crm.leads enable row level security;
alter table crm.opportunities enable row level security;
alter table crm.processed_events enable row level security; -- internal, no policies for `authenticated` (same pattern as core.domain_events)

-- ----------------------------------------------------------------------------
-- crm.leads
-- Layer 3 (role/feature): crm.lead.view / crm.lead.create / crm.lead.update
-- Layer 4 (ownership): assigned_to = self, UNLESS crm.lead.manage_team
--                       (Sales Manager-level override — sees/edits every
--                       Lead within their Layer 1+2 scope, not just their own)
-- ----------------------------------------------------------------------------
create policy leads_select on crm.leads
  for select
  to authenticated
  using (
    core.current_role_has_permission('crm.lead.view')
    and deleted_at is null
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
    and (
      assigned_to = core.current_user_id()
      or core.current_role_has_permission('crm.lead.manage_team')
    )
  );

create policy leads_insert on crm.leads
  for insert
  to authenticated
  with check (
    core.current_role_has_permission('crm.lead.create')
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
  );

create policy leads_update on crm.leads
  for update
  to authenticated
  using (
    core.current_role_has_permission('crm.lead.update')
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
    and (
      assigned_to = core.current_user_id()
      or core.current_role_has_permission('crm.lead.manage_team')
    )
  )
  with check (company_id = core.current_company_id());

-- No delete policy — soft delete only (DATABASE_GUIDELINES.md §5), via the
-- update policy above setting deleted_at/deleted_by.

-- ----------------------------------------------------------------------------
-- crm.opportunities — identical shape, its own permission codes.
-- ----------------------------------------------------------------------------
create policy opportunities_select on crm.opportunities
  for select
  to authenticated
  using (
    core.current_role_has_permission('crm.opportunity.view')
    and deleted_at is null
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
    and (
      assigned_to = core.current_user_id()
      or core.current_role_has_permission('crm.opportunity.manage_team')
    )
  );

create policy opportunities_insert on crm.opportunities
  for insert
  to authenticated
  with check (
    core.current_role_has_permission('crm.opportunity.view') -- Opportunities are only ever created by crm.qualify_lead() or a manager's manual-open action, both requiring at least view
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
  );

create policy opportunities_update on crm.opportunities
  for update
  to authenticated
  using (
    core.current_role_has_permission('crm.opportunity.view')
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
    and (
      assigned_to = core.current_user_id()
      or core.current_role_has_permission('crm.opportunity.manage_team')
    )
  )
  with check (company_id = core.current_company_id());
