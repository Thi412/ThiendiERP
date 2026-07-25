-- ============================================================================
-- Migration 053: SECURITY FIX — restrict internal-only SECURITY DEFINER
-- functions to service_role, closing a real cross-tenant vulnerability.
--
-- DISCOVERED DURING THIS ROUND'S API CONTRACT REVIEW (Checklist Engine
-- stabilization, objective 1: "freeze the public API, mark internal/
-- private functions"). While classifying every documents.* function as
-- public (authenticated-callable) or internal (service_role-only), a real
-- exploit was found and reproduced live against this sandbox's Postgres:
--
--   documents.create_checklist_instance() is SECURITY DEFINER (so its own
--   internal INSERT bypasses RLS entirely, by design — it's meant to run
--   as a trusted internal step other modules' handlers call into) but had
--   NEVER had `REVOKE ... FROM PUBLIC` applied. In PostgreSQL, EXECUTE on
--   a newly-created function is granted to PUBLIC by default unless
--   explicitly revoked — a fact that had already been correctly handled
--   for finance/education/immigration.handle_contract_signed() (each has
--   its own explicit `revoke all ... from public`) but was missed for two
--   documents.* functions.
--
--   Reproduced exploit: a real, legitimately-authenticated user (their own
--   valid login, a real role, a real company) called
--   documents.create_checklist_instance() directly via RPC with a
--   DIFFERENT company's real company_id/branch_id (values an attacker
--   could obtain by guessing, enumeration, or a leak elsewhere) and
--   successfully created a documents.checklist_instances row under that
--   OTHER company — a genuine cross-tenant data-isolation breach. The
--   function itself never validates that p_company_id matches the
--   caller's own core.current_company_id(); its SECURITY DEFINER-ness
--   means the RLS policies that would normally catch this (which check
--   exactly that) never run at all for its own internal INSERT.
--
--   documents.send_overdue_reminders() has the identical gap: SECURITY
--   DEFINER, no internal tenant/permission check of its own, no `revoke
--   ... from public` ever applied (migrations 044 and 047's grant
--   statements only ever ADDED service_role, never removed PUBLIC).
--
-- A SECOND LAYER of the same mistake, found while writing the fix below:
-- migration 044 also granted EXECUTE on create_checklist_instance()
-- DIRECTLY to `authenticated` (not just relying on the PUBLIC default) —
-- so revoking from PUBLIC alone was not enough; `authenticated` needed an
-- explicit REVOKE too. Caught by re-testing the exploit immediately after
-- the first attempt at this fix, which showed it still succeeding.
--
-- THE FIX: both functions are meant to be internal-only — called by
-- other modules' own service_role-gated handlers, or by a scheduled job
-- (send_overdue_reminders) — never directly by an end-user session. No
-- application code anywhere in this codebase calls either of them
-- directly (confirmed by search); restricting them to service_role has
-- zero impact on any legitimate functionality. This is the CORRECT fix,
-- not a workaround: these two functions belong in the "internal/private"
-- category the API contract documentation (docs/checklist-engine/
-- API_CONTRACT.md) formally defines, and now actually enforces.
--
-- core.handle_new_auth_user() is also explicitly locked down below for
-- defense-in-depth, even though its `trigger` return type already makes
-- it non-callable via a direct SELECT — the API contract should say what
-- it means, not rely on an incidental type-system side effect to keep a
-- trigger function safe.
-- ============================================================================

revoke all on function documents.create_checklist_instance(text, text, uuid, uuid, uuid, jsonb, uuid) from public;
revoke all on function documents.create_checklist_instance(text, text, uuid, uuid, uuid, jsonb, uuid) from authenticated;
grant execute on function documents.create_checklist_instance(text, text, uuid, uuid, uuid, jsonb, uuid) to service_role;

revoke all on function documents.send_overdue_reminders() from public;
revoke all on function documents.send_overdue_reminders() from authenticated;
grant execute on function documents.send_overdue_reminders() to service_role;

revoke all on function core.handle_new_auth_user() from public;
revoke all on function core.handle_new_auth_user() from authenticated;
