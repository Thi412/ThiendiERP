-- ============================================================================
-- Migration 034: RLS policies + grants for immigration.cases
-- Refs: PROJECT_DOCUMENTATION.md §9 (canonical four-layer RLS strategy).
--
-- Same Layer-1/2/3-only shape as finance.invoices and education.students:
-- Visa staff need branch-wide visibility, not per-consultant ownership.
-- Extra sensitivity note carried over from SRS-020 §17: this table will
-- eventually sit alongside medical/biometric data (future rounds), which
-- is treated as more sensitive than ordinary business records — worth
-- keeping in mind if/when this policy is extended, even though this
-- round's `cases` table itself holds only contact info, nothing medical.
--
-- service_role grants included directly in this migration, same as
-- education's (migration 030) — applying the lesson from Finance's round
-- immediately rather than needing a follow-up migration.
-- ============================================================================

grant usage on schema immigration to authenticated;
grant select, insert, update on all tables in schema immigration to authenticated;
alter default privileges in schema immigration grant select, insert, update on tables to authenticated;

alter table immigration.cases enable row level security;
alter table immigration.processed_events enable row level security; -- internal, no policies for `authenticated`

create policy cases_select on immigration.cases
  for select
  to authenticated
  using (
    core.current_role_has_permission('immigration.case.view')
    and deleted_at is null
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
  );

-- No INSERT policy for `authenticated` — Case creation is event-driven
-- only, via immigration.handle_contract_signed() (migration 035), which
-- is SECURITY DEFINER and called exclusively by the
-- service_role-authenticated Event Bus dispatcher. A manual/exceptional
-- case-creation path (SRS-020 §13: "for edge cases... requires Visa
-- Manager approval") is explicitly out of scope this round, matching how
-- CRM's Opportunity has no manual-creation UI yet either.

grant usage on schema immigration to service_role;
grant select, insert, update on all tables in schema immigration to service_role;
alter default privileges in schema immigration grant select, insert, update on tables to service_role;
