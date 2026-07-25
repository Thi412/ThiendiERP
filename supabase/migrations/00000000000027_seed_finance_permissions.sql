-- ============================================================================
-- Migration 027: seed finance.* permissions.
-- Refs: SRS-016 (amended), SRS-003 (canonical roles).
--
-- Invoice/Payment Schedule creation is event-driven only
-- (finance.handle_contract_signed(), migration 026) — there is
-- deliberately no "finance.invoice.create" permission, since no human
-- action creates an Invoice directly (PROJECT_DOCUMENTATION.md §6, §7.3).
-- ============================================================================

insert into core.permissions (code, module, action, description) values
  ('finance.invoice.view',   'finance', 'view',   'View Invoices, Payment Schedules, and Payments'),
  ('finance.payment.record', 'finance', 'create', 'Record a Payment against an Invoice');

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  (r.name = 'finance' and p.code in ('finance.invoice.view', 'finance.payment.record'))
  or (r.name in ('branch_manager', 'ceo', 'super_admin') and p.code in ('finance.invoice.view', 'finance.payment.record'));
