-- ============================================================================
-- Migration 009: seed core.roles / core.permissions / core.role_permissions
-- Refs: SRS-003 (canonical role source of truth) §2, §3.
--
-- This data belongs in EVERY environment (dev/staging/prod) — unlike
-- supabase/seed.sql (sample company/branch/test data, dev-only), the role
-- list itself is not test data, it is the canonical business configuration
-- SRS-003 defines. Per SRS-003's own architectural note, this lives in the
-- database, not hard-coded in application code.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Internal roles (SRS-003 §2 "Internal Users")
-- ----------------------------------------------------------------------------
insert into core.roles (name, display_name, is_system_role, is_ai_actor, cross_branch_visible) values
  ('super_admin',          'Super Admin',          true, false, true),
  ('ceo',                  'CEO',                  true, false, true),
  ('branch_manager',       'Branch Manager',       true, false, false),
  ('sales_manager',        'Sales Manager',        true, false, false),
  ('sales_consultant',     'Sales Consultant',     true, false, false),
  ('visa_manager',         'Visa Manager',         true, false, false),
  ('visa_officer',         'Visa Officer',         true, false, false),
  ('marketing_manager',    'Marketing Manager',    true, false, false),
  ('marketing_executive',  'Marketing Executive',  true, false, false),
  ('academic_manager',     'Academic Manager',     true, false, false),
  ('teacher',              'Teacher',              true, false, false),
  ('finance',              'Finance',              true, false, false),
  ('hr',                   'HR',                   true, false, false),
  ('receptionist',         'Receptionist',         true, false, false),
  ('customer_support',     'Customer Support',     true, false, false);

-- ----------------------------------------------------------------------------
-- External roles (SRS-003 §2 "External Users")
-- ----------------------------------------------------------------------------
insert into core.roles (name, display_name, is_system_role, is_ai_actor, cross_branch_visible) values
  ('student',        'Student',         true, false, false),
  ('parent',         'Parent',          true, false, false),
  ('partner_school', 'Partner School',  true, false, false),
  ('agency_partner', 'Agency Partner',  true, false, false),
  ('applicant',      'Applicant',       true, false, false);

-- ----------------------------------------------------------------------------
-- AI actor roles (SRS-003 §2 "AI Users") — scoped, non-human, per SRS-019 §8
-- ----------------------------------------------------------------------------
insert into core.roles (name, display_name, is_system_role, is_ai_actor, cross_branch_visible) values
  ('ai_marketing',      'AI Marketing',      true, true, false),
  ('ai_sales',          'AI Sales',          true, true, false),
  ('ai_visa',           'AI Visa',           true, true, false),
  ('ai_teacher',        'AI Teacher',        true, true, false),
  ('ai_finance',        'AI Finance',        true, true, false),
  ('ai_ceo',            'AI CEO',            true, true, false),
  ('ai_customer_care',  'AI Customer Care',  true, true, false);

-- ----------------------------------------------------------------------------
-- Baseline permissions needed to exercise the RLS pilot (migration 008) and
-- the AI Gateway skeleton (migration 007). Module-specific permission sets
-- (crm.lead.*, finance.invoice.*, etc.) are seeded by each module's own
-- phase — Phase 1 only needs enough to prove the mechanism.
-- ----------------------------------------------------------------------------
insert into core.permissions (code, module, action, description) values
  ('core.users.manage',    'core', 'update',  'Manage other users'' profile, role, and branch assignment'),
  ('core.settings.manage', 'core', 'update',  'Edit Phase 1 minimal Settings values'),
  ('ai.usage.view',        'ai',   'view',    'View AI Gateway usage/cost across the company (future AI Usage Dashboard, SRS-023)');

-- ----------------------------------------------------------------------------
-- Grant the baseline permissions to the roles that should hold them.
-- ----------------------------------------------------------------------------
insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  (r.name in ('super_admin', 'ceo') and p.code in ('core.users.manage', 'core.settings.manage', 'ai.usage.view'))
  or (r.name in ('branch_manager', 'hr') and p.code = 'core.users.manage')
  or (r.name = 'branch_manager' and p.code = 'ai.usage.view');
