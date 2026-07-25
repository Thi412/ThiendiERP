-- ============================================================================
-- Migration 025: RLS policies + grants for finance.invoices,
-- finance.payment_schedules, finance.payments.
-- Refs: PROJECT_DOCUMENTATION.md §9 (canonical four-layer RLS strategy).
--
-- Layer 4 (ownership) works differently here than in CRM: Finance is a
-- department that needs company/branch-wide visibility of all invoicing,
-- not per-consultant ownership — there is no "assigned_to" column on
-- finance.invoices. So this module's RLS is Layers 1+2+3 only (company,
-- branch, role/permission) — the ownership layer simply doesn't apply to
-- this table, which is a legitimate per-module variation of the canonical
-- strategy (PROJECT_DOCUMENTATION.md §9 describes ownership filtering as
-- applying to "tables with an assigned_to/owner_id column" specifically).
-- ============================================================================

grant usage on schema finance to authenticated;
grant select, insert, update on all tables in schema finance to authenticated;
alter default privileges in schema finance grant select, insert, update on tables to authenticated;

alter table finance.invoices enable row level security;
alter table finance.payment_schedules enable row level security;
alter table finance.payments enable row level security;
alter table finance.processed_events enable row level security; -- internal, no policies for `authenticated` (same pattern as core.domain_events)

create policy invoices_select on finance.invoices
  for select
  to authenticated
  using (
    core.current_role_has_permission('finance.invoice.view')
    and deleted_at is null
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
  );

-- INSERT is exercised only from inside finance.handle_contract_signed()
-- (migration 026), which is SECURITY DEFINER and therefore does not need
-- an `authenticated`-role INSERT policy to succeed on its own — but the
-- Event Bus dispatcher (supabase/functions/event-dispatcher/index.ts) also
-- calls this function via the service-role client, which already bypasses
-- RLS entirely by Postgres role attribute (service_role has BYPASSRLS on a
-- standard Supabase project). No INSERT policy is granted to
-- `authenticated` here at all: nothing outside the trusted event-handling
-- path should ever be able to create an Invoice directly, matching
-- PROJECT_DOCUMENTATION.md §6's module-ownership rule that Finance, not
-- CRM and not a client request, is the sole creator of Invoice records.
create policy payment_schedules_select on finance.payment_schedules
  for select
  to authenticated
  using (
    exists (
      select 1 from finance.invoices i
      where i.id = invoice_id
        and i.deleted_at is null
        and core.current_role_has_permission('finance.invoice.view')
        and i.company_id = core.current_company_id()
        and (
          core.current_cross_branch_visible()
          or i.branch_id = core.current_branch_id()
        )
    )
  );

create policy payments_select on finance.payments
  for select
  to authenticated
  using (
    exists (
      select 1 from finance.invoices i
      where i.id = invoice_id
        and i.deleted_at is null
        and core.current_role_has_permission('finance.invoice.view')
        and i.company_id = core.current_company_id()
        and (
          core.current_cross_branch_visible()
          or i.branch_id = core.current_branch_id()
        )
    )
  );

-- Recording a payment IS a legitimate `authenticated`-role action (Finance
-- staff manually recording a bank transfer, say) — unlike Invoice/Payment
-- Schedule creation, this is not event-driven, so it gets a real INSERT
-- policy gated on a dedicated permission.
create policy payments_insert on finance.payments
  for insert
  to authenticated
  with check (
    core.current_role_has_permission('finance.payment.record')
    and exists (
      select 1 from finance.invoices i
      where i.id = invoice_id
        and i.company_id = core.current_company_id()
        and (
          core.current_cross_branch_visible()
          or i.branch_id = core.current_branch_id()
        )
    )
  );
