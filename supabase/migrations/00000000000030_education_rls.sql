-- ============================================================================
-- Migration 030: RLS policies + grants for education.students, education.enrollments
-- Refs: PROJECT_DOCUMENTATION.md §9 (canonical four-layer RLS strategy).
--
-- Same Layer-1/2/3-only shape as finance.invoices (migration 025): Academic
-- staff need branch-wide visibility of students, not per-consultant
-- ownership — there is no "assigned_to" column here either.
--
-- service_role grants are included directly in THIS migration (rather than
-- a separate later migration, unlike Finance's split across 025/028) —
-- applying the lesson learned in that round immediately, in the same
-- migration that creates the RLS policies, so the two are never out of
-- sync for a new schema again.
-- ============================================================================

grant usage on schema education to authenticated;
grant select, insert, update on all tables in schema education to authenticated;
alter default privileges in schema education grant select, insert, update on tables to authenticated;

alter table education.students enable row level security;
alter table education.enrollments enable row level security;
alter table education.processed_events enable row level security; -- internal, no policies for `authenticated`

create policy students_select on education.students
  for select
  to authenticated
  using (
    core.current_role_has_permission('education.student.view')
    and deleted_at is null
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
  );

-- No INSERT policy for `authenticated` at all — Student creation is
-- event-driven only, via education.handle_contract_signed() (migration
-- 031), which is SECURITY DEFINER and called exclusively by the
-- service_role-authenticated Event Bus dispatcher. Matches
-- finance.invoices' identical design (migration 025).
create policy enrollments_select on education.enrollments
  for select
  to authenticated
  using (
    exists (
      select 1 from education.students s
      where s.id = student_id
        and s.deleted_at is null
        and core.current_role_has_permission('education.student.view')
        and s.company_id = core.current_company_id()
        and (
          core.current_cross_branch_visible()
          or s.branch_id = core.current_branch_id()
        )
    )
  );

-- ----------------------------------------------------------------------------
-- service_role grants — same lesson as migration 028 (itself echoing
-- migration 011): the dispatcher's own direct reads (of core.domain_events,
-- crm.contracts/opportunities/leads for the payload) run as service_role
-- itself, and every new schema needs this explicitly, every time.
-- ----------------------------------------------------------------------------
grant usage on schema education to service_role;
grant select, insert, update on all tables in schema education to service_role;
alter default privileges in schema education grant select, insert, update on tables to service_role;
