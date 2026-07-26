-- ============================================================================
-- Migration 077: extend marketing.campaign.view to sales_consultant/
-- sales_manager -- found immediately while verifying Milestone 12: a
-- Sales Consultant creating a Lead has no way to look up which Campaign
-- to attribute it to if they cannot even see the campaigns list. This is
-- a real, necessary permission-scope gap in migration 076, not a
-- separate later decision -- fixed before calling that milestone done.
-- Read-only visibility only; create/update remain marketing-role-only.
-- ============================================================================

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  p.code = 'marketing.campaign.view'
  and r.name in ('sales_consultant', 'sales_manager')
on conflict do nothing;
