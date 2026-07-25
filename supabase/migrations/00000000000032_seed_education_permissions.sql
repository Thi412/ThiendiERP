-- ============================================================================
-- Migration 032: seed education.* permissions.
-- Refs: SRS-017 (amended), SRS-003 (canonical roles).
--
-- Student creation is event-driven only (education.handle_contract_signed(),
-- migration 031) — there is deliberately no "education.student.create"
-- permission, matching finance.invoice's identical reasoning.
-- ============================================================================

insert into core.permissions (code, module, action, description) values
  ('education.student.view', 'education', 'view', 'View Students and Enrollments');

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  (r.name in ('teacher', 'academic_manager') and p.code = 'education.student.view')
  or (r.name in ('branch_manager', 'ceo', 'super_admin') and p.code = 'education.student.view');
