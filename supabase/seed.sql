-- ============================================================================
-- supabase/seed.sql — LOCAL DEV / TEST DATA ONLY.
--
-- Unlike migrations/009's role seed (which is real canonical configuration
-- and must run in every environment), this file is sample data for local
-- development and is auto-applied by `supabase db reset` on your local
-- Supabase instance. Do NOT run this against staging or prod.
-- ============================================================================

insert into core.companies (name, tax_code, country, status)
values ('Thiên Di Education & Immigration (Dev)', '0000000000', 'Vietnam', 'active');

insert into core.branches (company_id, name, code, country, status)
select id, 'Can Tho HQ (Dev)', 'CT-HQ', 'Vietnam', 'active'
from core.companies
where name = 'Thiên Di Education & Immigration (Dev)';

-- Seed one Active test prompt so the AI Gateway skeleton (Workstream G) has
-- something real to route to end-to-end.
insert into ai.ai_agents (name, display_name, allowed_actions, default_provider)
values ('core_test_agent', 'Core Test Agent (Phase 1 only)', '["echo"]'::jsonb, 'anthropic');

insert into ai.ai_prompts (name, version, status, content)
values ('core.test_echo', 1, 'active', 'Repeat back the following input exactly, prefixed with "Echo: ": {{input}}');

-- NOTE: no core.users row is seeded here on purpose — a real auth.users
-- account (created via Supabase Auth sign-up) is what triggers
-- core.handle_new_auth_user() (migration 002) to create the matching
-- core.users row. After signing up locally, an admin (or a one-off local
-- SQL statement, for dev convenience only) should assign that user's
-- role_id/branch_id so RLS lets them see anything beyond their own row.
