-- ============================================================================
-- Migration 015: seed CRM permissions (SRS-003 §3 permission types applied
-- to the Lead/Opportunity feature set) and grant them to the relevant
-- canonical roles.
-- ============================================================================

insert into core.permissions (code, module, action, description) values
  ('crm.lead.view',              'crm', 'view',   'View Leads assigned to the current user'),
  ('crm.lead.create',            'crm', 'create', 'Create a new Lead'),
  ('crm.lead.update',            'crm', 'update', 'Edit a Lead assigned to the current user'),
  ('crm.lead.qualify',           'crm', 'update', 'Transition a Lead to Qualified (creates an Opportunity)'),
  ('crm.lead.manage_team',       'crm', 'view',   'View/edit every Lead within the manager''s branch scope, not just their own'),
  ('crm.opportunity.view',       'crm', 'view',   'View Opportunities assigned to the current user'),
  ('crm.opportunity.manage_team','crm', 'view',   'View/edit every Opportunity within the manager''s branch scope, not just their own');

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  -- Individual contributor: their own Leads/Opportunities only.
  (r.name = 'sales_consultant' and p.code in (
    'crm.lead.view', 'crm.lead.create', 'crm.lead.update', 'crm.lead.qualify', 'crm.opportunity.view'
  ))
  -- Manager: everything a consultant has, plus team-wide visibility/editing.
  or (r.name = 'sales_manager' and p.code in (
    'crm.lead.view', 'crm.lead.create', 'crm.lead.update', 'crm.lead.qualify', 'crm.lead.manage_team',
    'crm.opportunity.view', 'crm.opportunity.manage_team'
  ))
  -- Branch Manager: same as Sales Manager for CRM purposes (cross-department oversight).
  or (r.name = 'branch_manager' and p.code in (
    'crm.lead.view', 'crm.lead.manage_team', 'crm.opportunity.view', 'crm.opportunity.manage_team'
  ))
  -- CEO / Super Admin: full access (already cross_branch_visible = true, migration 009).
  or (r.name in ('ceo', 'super_admin') and p.code in (
    'crm.lead.view', 'crm.lead.create', 'crm.lead.update', 'crm.lead.qualify', 'crm.lead.manage_team',
    'crm.opportunity.view', 'crm.opportunity.manage_team'
  ));
