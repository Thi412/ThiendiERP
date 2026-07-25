-- ============================================================================
-- Migration 037: crm.opportunity.update permission + tighten
-- crm.opportunities' UPDATE RLS policy.
--
-- PROACTIVE FIX, applying the lesson from the Contract round (migration
-- 022's comments, README's "two real bugs" writeup) BEFORE it becomes a
-- live bug rather than after: crm.opportunities has only 'view' and
-- 'manage_team' permissions (no 'update'), which means the ORIGINAL
-- opportunities_update policy (migration 013) was gated on the coarse
-- crm.opportunity.view — anyone who could see an Opportunity could also
-- update it. This was dormant only because no function had exercised an
-- Opportunity UPDATE yet; this round's Pipeline Board functions
-- (migration 038) are the first to do so, so the gap is closed here first
-- instead of being discovered by testing after the fact.
-- ============================================================================

insert into core.permissions (code, module, action, description) values
  ('crm.opportunity.update', 'crm', 'update', 'Change an Opportunity''s stage, mark it Won, or mark it Lost');

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  p.code = 'crm.opportunity.update'
  and r.name in ('sales_consultant', 'sales_manager', 'branch_manager', 'ceo', 'super_admin');

drop policy if exists opportunities_update on crm.opportunities;

create policy opportunities_update on crm.opportunities
  for update
  to authenticated
  using (
    core.current_role_has_permission('crm.opportunity.update')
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
