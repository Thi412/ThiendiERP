-- ============================================================================
-- Migration 016: grant CRM Lead intake permission to AI Sales
-- AI Sales may create new Leads received from external channels.
-- It cannot view/update/qualify Leads or manage team Leads.
-- ============================================================================

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where r.name = 'ai_sales'
  and p.code = 'crm.lead.create'
on conflict (role_id, permission_id) do nothing;
