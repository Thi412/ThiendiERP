-- ============================================================================
-- Migration 021: RLS policies + grants for crm.contracts, crm.contract_items
-- Refs: PROJECT_DOCUMENTATION.md §9 (canonical four-layer RLS strategy).
--
-- Lesson applied from the Quotation round (see migration 017's header
-- comment): crm.upsert_draft_contract() and crm.mark_contract_signed()
-- (migration 022) are SECURITY INVOKER, so RLS is fully enforced for every
-- statement they run — INSERT policies on contract_items are required,
-- not optional, exactly like quotation_items.
-- ============================================================================

grant select, insert, update on all tables in schema crm to authenticated;
alter default privileges in schema crm grant select, insert, update on tables to authenticated;

-- crm.contract_items (and crm.quotation_items before it) are child line-item
-- records replaced wholesale on every draft revision, not top-level
-- business entities subject to the soft-delete-only principle
-- (DATABASE_GUIDELINES.md §5 applies to Leads/Opportunities/Quotations/
-- Contracts themselves, not their line items) — real DELETE is legitimate
-- here specifically. The blanket grant above deliberately excludes DELETE,
-- so it's added explicitly, only for this one table.
grant delete on crm.contract_items to authenticated;

alter table crm.contracts enable row level security;
alter table crm.contract_items enable row level security;

-- ----------------------------------------------------------------------------
-- crm.contracts — same four-layer + ownership shape as every other CRM
-- table. crm.opportunity.manage_team continues to be the one manager
-- override permission for the whole Opportunity->Quotation->Contract
-- chain, rather than introducing a third manage_team permission.
-- ----------------------------------------------------------------------------
create policy contracts_select on crm.contracts
  for select
  to authenticated
  using (
    core.current_role_has_permission('crm.contract.view')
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

-- INSERT is exercised only from inside crm.upsert_draft_contract()
-- (SECURITY INVOKER, migration 022) — gated on the same crm.quotation.accept
-- permission that calls it (accepting a Quotation is what triggers this
-- upsert), not a separate "create contract" permission, since there is no
-- standalone "create a contract" user action in this round.
create policy contracts_insert on crm.contracts
  for insert
  to authenticated
  with check (
    core.current_role_has_permission('crm.quotation.accept')
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
  );

create policy contracts_update on crm.contracts
  for update
  to authenticated
  using (
    core.current_role_has_permission('crm.contract.view')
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
-- crm.contract_items — visibility inherits from the parent Contract, same
-- pattern as quotation_items (migration 017).
-- ----------------------------------------------------------------------------
create policy contract_items_select on crm.contract_items
  for select
  to authenticated
  using (
    exists (
      select 1 from crm.contracts c
      where c.id = contract_id
        and c.deleted_at is null
        and core.current_role_has_permission('crm.contract.view')
        and c.company_id = core.current_company_id()
        and (
          core.current_cross_branch_visible()
          or c.branch_id = core.current_branch_id()
        )
        and (
          c.assigned_to = core.current_user_id()
          or core.current_role_has_permission('crm.opportunity.manage_team')
        )
    )
  );

create policy contract_items_insert on crm.contract_items
  for insert
  to authenticated
  with check (
    exists (
      select 1 from crm.contracts c
      where c.id = contract_id
        and core.current_role_has_permission('crm.quotation.accept')
        and c.company_id = core.current_company_id()
        and (
          core.current_cross_branch_visible()
          or c.branch_id = core.current_branch_id()
        )
    )
  );

-- Items are replaced wholesale on every upsert (delete + reinsert within
-- crm.upsert_draft_contract()), so a DELETE policy is needed too — scoped
-- identically to the insert policy above.
create policy contract_items_delete on crm.contract_items
  for delete
  to authenticated
  using (
    exists (
      select 1 from crm.contracts c
      where c.id = contract_id
        and core.current_role_has_permission('crm.quotation.accept')
        and c.company_id = core.current_company_id()
        and (
          core.current_cross_branch_visible()
          or c.branch_id = core.current_branch_id()
        )
    )
  );
