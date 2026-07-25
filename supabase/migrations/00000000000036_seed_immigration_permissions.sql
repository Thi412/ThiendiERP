-- ============================================================================
-- Migration 036: seed immigration.* permissions.
-- Refs: SRS-020 (Immigration Case Management), SRS-003 (canonical roles).
--
-- Case creation is event-driven only (immigration.handle_contract_signed(),
-- migration 035) — no "immigration.case.create" permission, matching
-- finance.invoice and education.student's identical reasoning.
-- ============================================================================

insert into core.permissions (code, module, action, description) values
  ('immigration.case.view', 'immigration', 'view', 'View Immigration Cases');

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  (r.name in ('visa_officer', 'visa_manager') and p.code = 'immigration.case.view')
  or (r.name in ('branch_manager', 'ceo', 'super_admin') and p.code = 'immigration.case.view');
