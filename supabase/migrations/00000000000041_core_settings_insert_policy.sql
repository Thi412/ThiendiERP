-- ============================================================================
-- Migration 041: core.settings INSERT policy.
--
-- Discovered via testing (this round's verification script): core.settings
-- had a SELECT and an UPDATE policy (migration 008) but no INSERT policy
-- at all, and no `ai_routing_config` row had ever actually been seeded for
-- any company (the AI Gateway's router.ts always fell back to its
-- PHASE_1_FALLBACK_DEFAULT instead). An UPDATE-only screen would silently
-- affect zero rows the first time any company tries to configure AI
-- routing. Settings screens for config that may not have a row yet must
-- upsert, and upserting requires both grants — this migration adds the
-- missing half.
-- ============================================================================

create policy settings_insert on core.settings
  for insert
  to authenticated
  with check (
    core.current_role_has_permission('core.settings.manage')
    and company_id = core.current_company_id()
  );
