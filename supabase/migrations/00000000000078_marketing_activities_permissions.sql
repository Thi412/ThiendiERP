-- ============================================================================
-- Migration 078: extend Activities & Tasks permissions to marketing roles
-- -- Campaigns are now a legitimate Activities owner (Milestone 12),
-- mirroring migration 074's identical extension for the finance role.
-- ============================================================================

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  r.name in ('marketing_manager', 'marketing_executive')
  and p.code in ('activities.activity.view', 'activities.activity.create', 'activities.activity.complete')
on conflict do nothing;
