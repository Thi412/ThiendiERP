-- ============================================================================
-- Migration 019: seed crm.quotation.* permissions.
-- Reuses crm.opportunity.manage_team for the "manager sees/edits every
-- Quotation" override (a Quotation belongs to an Opportunity, so the same
-- team-visibility permission governs both — no separate
-- crm.quotation.manage_team is introduced).
-- ============================================================================

insert into core.permissions (code, module, action, description) values
  ('crm.quotation.view',   'crm', 'view',   'View Quotations for Opportunities assigned to the current user'),
  ('crm.quotation.create', 'crm', 'create', 'Create a new Quotation (and its line items) for an Opportunity'),
  ('crm.quotation.send',   'crm', 'update', 'Send a Quotation to the customer'),
  ('crm.quotation.accept', 'crm', 'update', 'Record a Quotation as Accepted'),
  ('crm.quotation.reject', 'crm', 'update', 'Record a Quotation as Rejected');

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  (r.name = 'sales_consultant' and p.code in (
    'crm.quotation.view', 'crm.quotation.create', 'crm.quotation.send', 'crm.quotation.accept', 'crm.quotation.reject'
  ))
  or (r.name in ('sales_manager', 'branch_manager') and p.code in (
    'crm.quotation.view', 'crm.quotation.create', 'crm.quotation.send', 'crm.quotation.accept', 'crm.quotation.reject'
  ))
  or (r.name in ('ceo', 'super_admin') and p.code in (
    'crm.quotation.view', 'crm.quotation.create', 'crm.quotation.send', 'crm.quotation.accept', 'crm.quotation.reject'
  ));
