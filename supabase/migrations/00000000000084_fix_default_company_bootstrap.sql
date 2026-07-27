-- ============================================================================
-- Migration 084: PRODUCTION INCIDENT FIX.
--
-- core.handle_new_auth_user() (migration 002) assumes core.companies
-- already has at least one row (falls back to "the first company by
-- created_at"). That row is only ever created by supabase/seed.sql,
-- which is explicitly local-dev-only and is NEVER applied to a linked
-- remote/production project by `supabase db push` -- seed files are not
-- part of the migration history. Production's core.companies was
-- therefore empty, so v_default_company_id resolved to NULL, and every
-- signup/admin-create-user call failed the NOT NULL constraint on
-- core.users.company_id, rolling back the whole auth.users insert (hence
-- the 500s on both /auth/v1/signup and /auth/v1/admin/users).
--
-- Two parts:
--   1. Idempotent bootstrap: create a real company if (and only if) none
--      exists yet -- safe to run multiple times, safe to run in any
--      environment (local/staging/prod), never overwrites an existing
--      company.
--   2. Harden the trigger itself: if core.companies is STILL empty when
--      a new auth user is created (bootstrap didn't run, or ran after
--      this trigger already fired once), raise a clear, actionable
--      error instead of letting a bare NOT NULL violation surface at
--      the Auth API layer with no context -- this is a genuine defensive
--      fix, not just a workaround for right now.
-- ============================================================================

-- Part 1: one-time, idempotent bootstrap. Replace the placeholder values
-- with your real company details before running this against production
-- -- do not leave "REPLACE_ME" values in a live database.
insert into core.companies (name, tax_code, country, status)
select 'REPLACE_ME — Your Real Company Name', 'REPLACE_ME — Tax Code', 'Vietnam', 'active'
where not exists (select 1 from core.companies);

insert into core.branches (company_id, name, code, country, status)
select c.id, 'REPLACE_ME — HQ Branch Name', 'HQ', 'Vietnam', 'active'
from core.companies c
where not exists (select 1 from core.branches)
order by c.created_at asc
limit 1;

-- Part 2: harden the trigger function so this class of failure is
-- self-diagnosing if it ever happens again (e.g. someone deletes the
-- only company row, or this migration runs before Part 1 in some
-- deploy ordering).
create or replace function core.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = core, public
as $$
declare
  v_default_company_id uuid;
begin
  select id into v_default_company_id from core.companies order by created_at asc limit 1;

  if v_default_company_id is null then
    raise exception
      'core.handle_new_auth_user(): no row exists in core.companies. '
      'This environment was never bootstrapped with a company -- '
      'supabase/seed.sql is local-dev-only and is not applied to remote '
      'projects by `supabase db push`. Run migration 00000000000084''s '
      'bootstrap INSERT (with your real company details) against this '
      'database before any user can sign up.';
  end if;

  insert into core.users (auth_id, email, company_id, status)
  values (new.id, new.email, v_default_company_id, 'inactive');

  return new;
end;
$$;
