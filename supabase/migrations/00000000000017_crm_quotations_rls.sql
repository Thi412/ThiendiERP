-- ============================================================================
-- Migration 017: RLS policies + grants for crm.quotations, crm.quotation_items
-- Refs: PROJECT_DOCUMENTATION.md §9 (canonical four-layer RLS strategy).
-- Same pattern as crm.leads/crm.opportunities (migration 013).
-- ============================================================================

grant select, insert, update on all tables in schema crm to authenticated;
alter default privileges in schema crm grant select, insert, update on tables to authenticated;

alter table crm.quotations enable row level security;
alter table crm.quotation_items enable row level security;

-- ----------------------------------------------------------------------------
-- crm.quotations — Layer 1+2+3+4, same ownership shape as Leads/Opportunities.
-- ----------------------------------------------------------------------------
create policy quotations_select on crm.quotations
  for select
  to authenticated
  using (
    core.current_role_has_permission('crm.quotation.view')
    and deleted_at is null
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
    and (
      assigned_to = core.current_user_id()
      or core.current_role_has_permission('crm.opportunity.manage_team')
    )
  );

create policy quotations_insert on crm.quotations
  for insert
  to authenticated
  with check (
    core.current_role_has_permission('crm.quotation.create')
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
  );

create policy quotations_update on crm.quotations
  for update
  to authenticated
  using (
    core.current_role_has_permission('crm.quotation.view')
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
    and (
      assigned_to = core.current_user_id()
      or core.current_role_has_permission('crm.opportunity.manage_team')
    )
  )
  with check (company_id = core.current_company_id());

-- ----------------------------------------------------------------------------
-- crm.quotation_items — visibility inherits from the parent Quotation
-- (matches the Document Management pattern in SRS-025 §15: a child record's
-- permission is the parent's, not a second independent system).
--
-- INSERT is exercised only from inside crm.create_quotation_draft()
-- (migration 018) — but that function is SECURITY INVOKER, meaning RLS is
-- still fully enforced for every statement it runs, including this INSERT.
-- (An earlier version of this migration omitted this policy entirely,
-- reasoning that "no direct client insert" meant no policy was needed —
-- that was wrong, and real testing against Postgres caught it immediately:
-- SECURITY INVOKER is not a bypass. The policy below is what actually
-- makes crm.create_quotation_draft() work, not a convenience.)
-- ----------------------------------------------------------------------------
create policy quotation_items_select on crm.quotation_items
  for select
  to authenticated
  using (
    exists (
      select 1 from crm.quotations q
      where q.id = quotation_id
        and q.deleted_at is null
        and core.current_role_has_permission('crm.quotation.view')
        and q.company_id = core.current_company_id()
        and (
          core.current_cross_branch_visible()
          or q.branch_id = core.current_branch_id()
        )
        and (
          q.assigned_to = core.current_user_id()
          or core.current_role_has_permission('crm.opportunity.manage_team')
        )
    )
  );

create policy quotation_items_insert on crm.quotation_items
  for insert
  to authenticated
  with check (
    exists (
      select 1 from crm.quotations q
      where q.id = quotation_id
        and core.current_role_has_permission('crm.quotation.create')
        and q.company_id = core.current_company_id()
        and (
          core.current_cross_branch_visible()
          or q.branch_id = core.current_branch_id()
        )
    )
  );
