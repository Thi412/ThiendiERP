-- ============================================================================
-- Migration 074: extend Activities & Tasks permissions to the finance
-- role -- Invoices are now a legitimate Activities owner (Milestone 10),
-- but the finance role was never included when Activities' permissions
-- were first seeded in Milestone 4 (that round only anticipated Lead/
-- Opportunity's own sales roles). Additive only -- no change to any
-- existing role's permissions.
-- ============================================================================

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  r.name = 'finance'
  and p.code in ('activities.activity.view', 'activities.activity.create', 'activities.activity.complete')
on conflict do nothing;
