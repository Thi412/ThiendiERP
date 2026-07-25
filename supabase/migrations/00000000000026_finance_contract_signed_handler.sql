-- ============================================================================
-- Migration 026: finance.handle_contract_signed() — the first real
-- cross-module ContractSigned subscriber.
-- Refs: SRS-016 §2a (amended), PROJECT_DOCUMENTATION.md §7.3, §7.4, §8.1.
--
-- SECURITY DEFINER, and EXECUTE is granted ONLY to `service_role` — never
-- to `authenticated`. This function creates business records (an Invoice)
-- purely from an event payload with no RLS-checked caller context, which
-- is only safe because the ONLY caller is the trusted Event Bus dispatcher
-- (supabase/functions/event-dispatcher/index.ts), itself running under the
-- service-role key. If this were callable by `authenticated`, any signed-in
-- user could fabricate an Invoice for an arbitrary contract_id — exactly
-- the kind of privileged-bypass mistake SYSTEM_ARCHITECTURE.md §6 and
-- lib/supabase/service-role.ts's comments warn against, so the grant is
-- deliberately narrow.
-- ============================================================================

create or replace function finance.handle_contract_signed(
  p_event_id       uuid,
  p_contract_id    uuid,
  p_opportunity_id uuid,
  p_company_id     uuid,
  p_branch_id      uuid,
  p_total_value    numeric,
  p_currency       text
)
returns uuid  -- the new invoice_id, or NULL if this event was already processed
language plpgsql
security definer
set search_path = finance, core, public
as $$
declare
  v_subscriber_name text := 'finance.contract_signed_invoice_creator';
  v_invoice_id      uuid;
  v_invoice_number  text;
begin
  -- Idempotency (PROJECT_DOCUMENTATION.md §7.4): has this exact event
  -- already been handled by this subscriber? If so, no-op — this is what
  -- makes at-least-once delivery from the Event Bus (§8.1) safe.
  if exists (
    select 1 from finance.processed_events
    where event_id = p_event_id and subscriber_name = v_subscriber_name
  ) then
    return null;
  end if;

  -- Defensive second check: even if a different event_id somehow pointed
  -- at a contract_id we've already invoiced (should not happen given
  -- crm.mark_contract_signed()'s own guards, but this function must not
  -- assume the payload is trustworthy input from a black box), rely on
  -- the table's own unique(contract_id) constraint rather than silently
  -- creating a duplicate.
  select id into v_invoice_id from finance.invoices where contract_id = p_contract_id;

  if v_invoice_id is not null then
    insert into finance.processed_events (event_id, subscriber_name) values (p_event_id, v_subscriber_name)
    on conflict do nothing;
    return v_invoice_id;
  end if;

  v_invoice_number := 'INV-' || to_char(now(), 'YYYY') || '-' || lpad((floor(random() * 999999))::text, 6, '0');

  insert into finance.invoices (
    company_id, branch_id, contract_id, opportunity_id, invoice_number, status, currency, total_amount
  ) values (
    p_company_id, p_branch_id, p_contract_id, p_opportunity_id, v_invoice_number, 'issued',
    coalesce(p_currency, 'VND'), p_total_value
  )
  returning id into v_invoice_id;

  -- One installment, due in 30 days — a real payment-terms configuration
  -- (multiple installments, different due windows) is Settings/SRS-024
  -- territory (crm_pipeline_config-style per-module configuration), not
  -- hard-coded further than this single reasonable default.
  insert into finance.payment_schedules (invoice_id, installment_number, due_date, amount, status)
  values (v_invoice_id, 1, (current_date + interval '30 days')::date, p_total_value, 'pending');

  insert into finance.processed_events (event_id, subscriber_name) values (p_event_id, v_subscriber_name);

  return v_invoice_id;
end;
$$;

revoke all on function finance.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, numeric, text) from public;
grant execute on function finance.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, numeric, text) to service_role;
