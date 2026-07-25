-- ============================================================================
-- Migration 046: missing UPDATE policy on documents.checklist_instances.
--
-- Discovered via testing (this round's verification script): migration 043
-- gave documents.checklist_instances a SELECT policy only. RLS with no
-- UPDATE policy at all silently filters an UPDATE's WHERE clause to zero
-- matching rows — Postgres does NOT raise an error for this, it just
-- affects 0 rows. documents.verify_checklist_item() (migration 044) has
-- no "if not found" guard after its own UPDATE to checklist_instances (set
-- status = 'completed'), so the bug was invisible: the ChecklistCompleted
-- event still published correctly (referencing the right instance_id, from
-- data already in memory), giving every appearance of success while the
-- instance's own status silently never changed. Only a follow-up query
-- confirming the actual persisted status caught it.
--
-- Two fixes: the missing policy (here), and the missing "if not found"
-- guard (migration 047's replacement of the function) — the same
-- "explicit permission/mutation-outcome check inside the function, never
-- assume an UPDATE succeeded" lesson applied consistently across every
-- module in this codebase, now extended to cover the RLS-silently-no-ops
-- case specifically, not just the permission-denied case.
-- ============================================================================

create policy checklist_instances_update on documents.checklist_instances
  for update
  to authenticated
  using (
    core.current_role_has_permission('documents.checklist.view')
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
  )
  with check (company_id = core.current_company_id());
