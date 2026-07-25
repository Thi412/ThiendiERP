-- ============================================================================
-- Migration 005: current_user_context — the single, shared permission-
-- context resolution mechanism.
-- Refs: PROJECT_DOCUMENTATION.md §9 (canonical RLS strategy) and SRS-019 §8
-- (AI Gateway must execute under this same context, never a bypass).
--
-- THIS IS THE MOST IMPORTANT FILE IN PHASE 1. Every table's RLS policy, in
-- every module, in every future phase, must resolve "who is asking" through
-- these functions — never by re-deriving company_id/branch_id/role from
-- scratch inline in a policy. Getting this right once here is what the
-- Phase 1 Implementation Plan's §5 (Risks) flags as the highest-leverage
-- risk in the whole phase.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Scalar helpers, used directly inside RLS USING/WITH CHECK clauses.
-- SECURITY DEFINER with an explicit search_path (to avoid search_path
-- hijacking — see SECURITY_GUIDELINES.md), STABLE so Postgres can cache the
-- result within a single statement instead of re-querying per row.
-- ----------------------------------------------------------------------------

create or replace function core.current_company_id()
returns uuid
language sql
stable
security definer
set search_path = core, public
as $$
  select company_id
  from core.users
  where auth_id = auth.uid()
    and deleted_at is null
  limit 1;
$$;

create or replace function core.current_branch_id()
returns uuid
language sql
stable
security definer
set search_path = core, public
as $$
  select branch_id
  from core.users
  where auth_id = auth.uid()
    and deleted_at is null
  limit 1;
$$;

create or replace function core.current_role_id()
returns uuid
language sql
stable
security definer
set search_path = core, public
as $$
  select role_id
  from core.users
  where auth_id = auth.uid()
    and deleted_at is null
  limit 1;
$$;

-- RLS Layer 2 exception flag (PROJECT_DOCUMENTATION.md §9) — CEO/Super Admin
-- default true; every other role false unless changed in Settings (SRS-024).
create or replace function core.current_cross_branch_visible()
returns boolean
language sql
stable
security definer
set search_path = core, public
as $$
  select coalesce(r.cross_branch_visible, false)
  from core.users u
  join core.roles r on r.id = u.role_id
  where u.auth_id = auth.uid()
    and u.deleted_at is null
  limit 1;
$$;

-- Convenience: the current core.users.id itself (used for RLS Layer 4,
-- ownership checks — e.g. "assigned_to = core.current_user_id()").
create or replace function core.current_user_id()
returns uuid
language sql
stable
security definer
set search_path = core, public
as $$
  select id
  from core.users
  where auth_id = auth.uid()
    and deleted_at is null
  limit 1;
$$;

-- ----------------------------------------------------------------------------
-- Permission check helper — RLS Layer 3 (role-based feature access).
-- Every module's RLS policy that needs a coarse "does this role have this
-- permission at all" check (defense in depth on top of the API-layer RBAC
-- check, per PROJECT_DOCUMENTATION.md §9 Layer 3) calls this rather than
-- hard-coding a role-name comparison.
-- ----------------------------------------------------------------------------
create or replace function core.current_role_has_permission(p_permission_code text)
returns boolean
language sql
stable
security definer
set search_path = core, public
as $$
  select exists (
    select 1
    from core.role_permissions rp
    join core.permissions p on p.id = rp.permission_id
    where rp.role_id = core.current_role_id()
      and p.code = p_permission_code
  );
$$;

-- ----------------------------------------------------------------------------
-- Row-returning version — used from application/TypeScript code (via RPC)
-- wherever the full context is needed at once (e.g., attaching it to an AI
-- Gateway job, SRS-019 §8), rather than four separate round trips.
-- ----------------------------------------------------------------------------
create or replace function core.current_user_context()
returns table (
  user_id                uuid,
  company_id             uuid,
  branch_id              uuid,
  role_id                uuid,
  role_name              text,
  cross_branch_visible   boolean
)
language sql
stable
security definer
set search_path = core, public
as $$
  select u.id, u.company_id, u.branch_id, u.role_id, r.display_name, r.cross_branch_visible
  from core.users u
  left join core.roles r on r.id = u.role_id
  where u.auth_id = auth.uid()
    and u.deleted_at is null
  limit 1;
$$;

grant execute on function core.current_company_id() to authenticated;
grant execute on function core.current_branch_id() to authenticated;
grant execute on function core.current_role_id() to authenticated;
grant execute on function core.current_cross_branch_visible() to authenticated;
grant execute on function core.current_user_id() to authenticated;
grant execute on function core.current_role_has_permission(text) to authenticated;
grant execute on function core.current_user_context() to authenticated;
