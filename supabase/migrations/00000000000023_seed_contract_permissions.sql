-- ============================================================================
-- Migration 023: seed crm.contract.* permissions.
--
-- crm.contract.approve is deliberately NOT granted to sales_consultant —
-- approval is a manager-level check on discounted/high-value deals
-- (SRS-014 §16's approval-threshold pattern, applied here to Contracts
-- too), matching the general principle that the person who submits work
-- for approval should not also be the one approving it.
-- ============================================================================

insert into core.permissions (code, module, action, description) values
  ('crm.contract.view',            'crm', 'view',    'View Contracts for Opportunities assigned to the current user'),
  ('crm.contract.submit_approval', 'crm', 'update',  'Submit a draft Contract for approval'),
  ('crm.contract.approve',         'crm', 'approve', 'Approve a Contract pending approval'),
  ('crm.contract.send',            'crm', 'update',  'Send an approved Contract to the customer'),
  ('crm.contract.sign',            'crm', 'update',  'Record a Contract as Signed');

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  (r.name = 'sales_consultant' and p.code in (
    'crm.contract.view', 'crm.contract.submit_approval', 'crm.contract.send', 'crm.contract.sign'
  ))
  or (r.name in ('sales_manager', 'branch_manager') and p.code in (
    'crm.contract.view', 'crm.contract.submit_approval', 'crm.contract.approve', 'crm.contract.send', 'crm.contract.sign'
  ))
  or (r.name in ('ceo', 'super_admin') and p.code in (
    'crm.contract.view', 'crm.contract.submit_approval', 'crm.contract.approve', 'crm.contract.send', 'crm.contract.sign'
  ));
