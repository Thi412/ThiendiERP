-- ============================================================================
-- Migration 008: Row Level Security policies
-- Refs: PROJECT_DOCUMENTATION.md §9 (canonical four-layer strategy),
-- Phase 1 Implementation Plan Workstream D.
--
-- core.users is the PILOT CASE — the four layers (Company → Branch → Role →
-- Ownership) are fully worked out here, in the exact resolution order the
-- canonical strategy specifies, and this is the pattern every future
-- module's RLS policy (crm.leads in Phase 2, etc.) must copy verbatim
-- rather than re-deriving its own version.
--
-- Every other table below gets a sensible, documented baseline policy —
-- Phase 1 does not need to perfect every table's RLS design, only prove the
-- mechanism on the pilot case and enable RLS everywhere so nothing is
-- accidentally left open.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- core.users — THE PILOT CASE
-- ----------------------------------------------------------------------------
alter table core.users enable row level security;

-- SELECT: Layer 1 (company) -> Layer 2 (branch, unless cross_branch_visible)
-- -> Layer 4 (ownership override: a user can always see their own row, even
-- before a branch_id has been assigned by an admin). Layer 3 (role/feature)
-- has no extra SELECT restriction for core.users specifically — every
-- authenticated colleague within the same company/branch may view basic
-- profile info (needed for assignment dropdowns across every module).
create policy users_select on core.users
  for select
  to authenticated
  using (
    deleted_at is null
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
      or id = core.current_user_id()
    )
  );

-- UPDATE: a user may always update their own row (self-service profile
-- edits); anyone else may update only if they pass Layer 1+2 AND hold the
-- 'core.users.manage' permission (Layer 3) — resolved via
-- core.current_role_has_permission(), never a hard-coded role-name check.
create policy users_update on core.users
  for update
  to authenticated
  using (
    company_id = core.current_company_id()
    and (
      id = core.current_user_id()
      or (
        (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
        and core.current_role_has_permission('core.users.manage')
      )
    )
  )
  with check (
    company_id = core.current_company_id()
  );

-- Deliberately NO insert/delete policy for the `authenticated` role.
-- Creation happens only via the on_auth_user_created trigger (migration 002,
-- SECURITY DEFINER, bypasses RLS by design). Deletion never happens at all —
-- DATABASE_GUIDELINES.md §5, soft delete only, via the UPDATE policy above
-- setting deleted_at/deleted_by.

-- ----------------------------------------------------------------------------
-- core.companies — Layer 1 root. A user sees only their own company row.
-- Mutation is an explicit future Settings (SRS-024) admin flow, not exposed
-- to `authenticated` in Phase 1.
-- ----------------------------------------------------------------------------
alter table core.companies enable row level security;

create policy companies_select on core.companies
  for select
  to authenticated
  using (
    deleted_at is null
    and id = core.current_company_id()
  );

-- ----------------------------------------------------------------------------
-- core.branches — Layer 1 + Layer 2.
-- ----------------------------------------------------------------------------
alter table core.branches enable row level security;

create policy branches_select on core.branches
  for select
  to authenticated
  using (
    deleted_at is null
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or id = core.current_branch_id()
    )
  );

-- ----------------------------------------------------------------------------
-- core.roles / core.permissions / core.role_permissions — reference/config
-- data. Readable by every authenticated user (role names/permission labels
-- are not sensitive; UIs need them for display), but never writable by
-- `authenticated` directly — role/permission administration is a reviewed
-- server action using the service-role client (see service-role.ts), not a
-- direct client mutation, until SRS-024's own Settings UI formalizes this.
-- ----------------------------------------------------------------------------
alter table core.roles enable row level security;
alter table core.permissions enable row level security;
alter table core.role_permissions enable row level security;

create policy roles_select on core.roles
  for select
  to authenticated
  using (deleted_at is null);

create policy permissions_select on core.permissions
  for select
  to authenticated
  using (true);

create policy role_permissions_select on core.role_permissions
  for select
  to authenticated
  using (true);

-- ----------------------------------------------------------------------------
-- core.settings — Layer 1 + a permission gate for mutation.
-- ----------------------------------------------------------------------------
alter table core.settings enable row level security;

create policy settings_select on core.settings
  for select
  to authenticated
  using (company_id = core.current_company_id());

create policy settings_update on core.settings
  for update
  to authenticated
  using (
    company_id = core.current_company_id()
    and core.current_role_has_permission('core.settings.manage')
  )
  with check (company_id = core.current_company_id());

-- ----------------------------------------------------------------------------
-- core.notifications — personal, not branch/company broad.
-- ----------------------------------------------------------------------------
alter table core.notifications enable row level security;

create policy notifications_select on core.notifications
  for select
  to authenticated
  using (user_id = core.current_user_id());

create policy notifications_update on core.notifications
  for update
  to authenticated
  using (user_id = core.current_user_id())
  with check (user_id = core.current_user_id());

-- ----------------------------------------------------------------------------
-- core.files — Layer 1 baseline. Ownership-level filtering (e.g. "only the
-- Lead's assigned Sales rep sees its attached files") is deferred to
-- SRS-025's own phase, since it depends on owner_type-specific business
-- rules that don't fully exist yet.
-- ----------------------------------------------------------------------------
alter table core.files enable row level security;

create policy files_select on core.files
  for select
  to authenticated
  using (
    deleted_at is null
    and company_id = core.current_company_id()
  );

-- ----------------------------------------------------------------------------
-- Event Bus internals — core.domain_events, core.domain_events_dead_letter,
-- core.processed_events.
--
-- PUBLISHING an event must happen in the same transaction as the state
-- change that caused it (the transactional outbox guarantee,
-- PROJECT_DOCUMENTATION.md §8.1), so publishing is allowed for `authenticated`
-- — but scoped to the caller's own company (Layer 1), so a module's server
-- action can insert a domain_events row as the requesting user rather than
-- needing a privileged bypass just to publish.
--
-- READING/DISPATCHING events, and everything about the dead-letter queue and
-- per-subscriber idempotency bookkeeping, stays internal — no SELECT policy
-- is granted to `authenticated`, so those tables are reachable for reading
-- only through the service-role client (the dispatcher Edge Function).
-- ----------------------------------------------------------------------------
alter table core.domain_events enable row level security;
alter table core.domain_events_dead_letter enable row level security;
alter table core.processed_events enable row level security;

create policy domain_events_insert on core.domain_events
  for insert
  to authenticated
  with check (
    company_id is null
    or company_id = core.current_company_id()
  );

-- ----------------------------------------------------------------------------
-- ai.ai_agents / ai.ai_prompts — reference/config data, readable by all
-- authenticated users (needed to display agent names in Copilot UIs),
-- mutation restricted to a reviewed server action (service-role), same
-- pattern as core.roles above.
-- ----------------------------------------------------------------------------
alter table ai.ai_agents enable row level security;
alter table ai.ai_prompts enable row level security;

create policy ai_agents_select on ai.ai_agents
  for select
  to authenticated
  using (true);

create policy ai_prompts_select on ai.ai_prompts
  for select
  to authenticated
  using (status = 'active');

-- ----------------------------------------------------------------------------
-- ai.ai_jobs — a user may see their own submitted jobs (needed to poll
-- GET /api/v1/ai/jobs/{id}, SRS-019 §12). Company-wide visibility (for a
-- future AI Usage Dashboard, SRS-023) is gated behind a permission, not
-- open to every colleague by default.
-- ----------------------------------------------------------------------------
alter table ai.ai_jobs enable row level security;

create policy ai_jobs_select on ai.ai_jobs
  for select
  to authenticated
  using (
    requested_by = core.current_user_id()
    or (
      company_id = core.current_company_id()
      and core.current_role_has_permission('ai.usage.view')
    )
  );

-- A caller may submit a job only as themselves, tagged with their own
-- company — this is what makes "the AI Gateway executes under the caller's
-- own permission context" (SRS-019 §8) literally true at the database
-- level, not just a design intention. There is no service-role bypass
-- needed for the job lifecycle itself.
create policy ai_jobs_insert on ai.ai_jobs
  for insert
  to authenticated
  with check (
    requested_by = core.current_user_id()
    and company_id = core.current_company_id()
  );

-- A caller may update only their own job (Phase 1 processes jobs
-- synchronously within the same request; a future async worker would run
-- under its own service context and is a Phase 7 concern, not Phase 1's).
create policy ai_jobs_update on ai.ai_jobs
  for update
  to authenticated
  using (requested_by = core.current_user_id())
  with check (requested_by = core.current_user_id());

create policy ai_logs_insert on ai.ai_logs
  for insert
  to authenticated
  with check (
    exists (
      select 1 from ai.ai_jobs j
      where j.id = job_id
        and j.requested_by = core.current_user_id()
    )
  );

create policy ai_usage_insert on ai.ai_usage
  for insert
  to authenticated
  with check (
    exists (
      select 1 from ai.ai_jobs j
      where j.id = job_id
        and j.requested_by = core.current_user_id()
    )
  );

-- ----------------------------------------------------------------------------
-- ai.ai_logs / ai.ai_usage / ai.ai_memory — internal bookkeeping and
-- potentially sensitive context. No direct client policy in Phase 1; read
-- access for future dashboards (SRS-023) and Gateway-internal logic goes
-- through the service-role client and the Gateway's own API, not a raw
-- table query from the browser.
-- ----------------------------------------------------------------------------
alter table ai.ai_logs enable row level security;
alter table ai.ai_usage enable row level security;
alter table ai.ai_memory enable row level security;
