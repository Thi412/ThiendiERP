-- ============================================================================
-- Migration 086: sales_manager was missing documents.checklist.view even
-- though sales_consultant (their own report) had it -- a pre-existing
-- inconsistency (from the original Checklist Engine permission seed,
-- long before this milestone), found while verifying Documents Hub v1
-- (migration 085): a manager should never see LESS than their own team.
-- Fixed here since Documents Hub is explicitly meant to be a
-- cross-functional workspace for exactly these roles. Additive only --
-- no existing role's permissions are removed.
-- ============================================================================

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  p.code = 'documents.checklist.view'
  and r.name = 'sales_manager'
on conflict do nothing;
