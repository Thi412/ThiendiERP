-- ============================================================================
-- Migration 045: seed documents.checklist.* permissions (SRS-026).
--
-- Instance creation is event/function-driven only (no
-- "documents.checklist.create_instance" permission needed) — matching
-- Invoice/Student/Case's identical reasoning throughout this codebase.
-- ============================================================================

insert into core.permissions (code, module, action, description) values
  ('documents.checklist.view',              'documents', 'view',   'View checklist instances, items, and uploaded files'),
  ('documents.checklist.upload',             'documents', 'create', 'Upload a document against a checklist item'),
  ('documents.checklist.verify',             'documents', 'approve','Verify or reject an uploaded checklist document'),
  ('documents.checklist.manage_templates',   'documents', 'update', 'Create/edit Checklist Templates and their items');

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  -- Visa staff: the first real consumer (Immigration), full working access.
  (r.name in ('visa_officer', 'visa_manager') and p.code in (
    'documents.checklist.view', 'documents.checklist.upload', 'documents.checklist.verify'
  ))
  -- Academic staff: same working access, for Education's future use.
  or (r.name in ('teacher', 'academic_manager') and p.code in (
    'documents.checklist.view', 'documents.checklist.upload', 'documents.checklist.verify'
  ))
  -- HR: same working access, for HR's future use.
  or (r.name = 'hr' and p.code in (
    'documents.checklist.view', 'documents.checklist.upload', 'documents.checklist.verify'
  ))
  -- Managers and above additionally manage templates (SRS-024-style
  -- "dynamic configuration" — a Settings-adjacent capability, not
  -- restricted to CEO/Super Admin only, since a Visa Manager configuring
  -- their own country checklists is the realistic day-to-day owner).
  or (r.name in ('visa_manager', 'academic_manager', 'branch_manager', 'ceo', 'super_admin') and p.code in (
    'documents.checklist.view', 'documents.checklist.manage_templates'
  ));
