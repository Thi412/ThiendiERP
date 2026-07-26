-- ============================================================================
-- Migration 072: Finance Foundation (Milestone 10).
--
-- Finance was, until now, pure raw CRUD via RLS: finance.payments had an
-- INSERT policy but no function ever synced finance.invoices' own
-- amount_paid/status, no payment_schedules installment was ever marked
-- paid, no event was ever published, and no concurrency protection
-- existed at all for two payments racing on the same invoice.
--
-- finance.record_payment() closes all of this in one function, following
-- the exact pattern every other transition function in this codebase
-- uses: explicit permission check, FOR UPDATE row locking, correct
-- amount_paid/status derivation, optional payment_schedule reconciliation,
-- and PaymentRecorded event publishing with branch_id/correlation_id/
-- actor_id.
--
-- finance.cancel_invoice() mirrors crm.cancel_contract()'s shape:
-- requires a reason, blocked once already paid/cancelled.
--
-- "Overdue" is deliberately NOT a function this migration adds --
-- determining overdue is a read-time, derived concept (does this
-- invoice have a pending payment_schedule installment whose due_date has
-- passed?), not a state transition a human or a real business event
-- triggers. Auto-flipping invoices to 'overdue' would need a scheduled
-- job this codebase has no infrastructure for yet -- treated as a Receivables
-- List query concern (features/finance/queries.ts), not a new mutation.
-- ============================================================================

create or replace function finance.record_payment(
  p_invoice_id          uuid,
  p_amount              numeric,
  p_method              text,
  p_reference           text default null,
  p_payment_schedule_id uuid default null,
  p_correlation_id      uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = finance, core, public
as $$
declare
  v_invoice finance.invoices%rowtype;
  v_actor uuid;
  v_payment_id uuid;
  v_new_amount_paid numeric;
  v_new_status text;
begin
  if not core.current_role_has_permission('finance.payment.record') then
    raise exception 'Missing permission: finance.payment.record';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be greater than zero.';
  end if;

  if p_method not in ('cash', 'bank_transfer', 'card', 'e_wallet', 'other') then
    raise exception 'Invalid payment method "%".', p_method;
  end if;

  v_actor := core.current_user_id();

  select * into v_invoice from finance.invoices where id = p_invoice_id for update;

  if not found then
    raise exception 'Invoice % not found, or not visible to you.', p_invoice_id;
  end if;

  if v_invoice.status = 'cancelled' then
    raise exception 'Invoice % is cancelled and cannot accept payments.', p_invoice_id;
  end if;

  if v_invoice.status = 'paid' then
    raise exception 'Invoice % is already fully paid.', p_invoice_id;
  end if;

  v_new_amount_paid := v_invoice.amount_paid + p_amount;

  if v_new_amount_paid > v_invoice.total_amount then
    raise exception 'Payment of % would exceed Invoice %''s remaining balance of %.',
      p_amount, p_invoice_id, (v_invoice.total_amount - v_invoice.amount_paid);
  end if;

  if p_payment_schedule_id is not null then
    if not exists (
      select 1 from finance.payment_schedules
      where id = p_payment_schedule_id and invoice_id = p_invoice_id
    ) then
      raise exception 'Payment schedule % does not belong to Invoice %.', p_payment_schedule_id, p_invoice_id;
    end if;
  end if;

  insert into finance.payments (invoice_id, payment_schedule_id, amount, method, reference, created_by)
  values (p_invoice_id, p_payment_schedule_id, p_amount, p_method, p_reference, v_actor)
  returning id into v_payment_id;

  v_new_status := case
    when v_new_amount_paid >= v_invoice.total_amount then 'paid'
    else 'partially_paid'
  end;

  update finance.invoices
  set amount_paid = v_new_amount_paid, status = v_new_status, updated_at = now(), updated_by = v_actor
  where id = p_invoice_id;

  if p_payment_schedule_id is not null then
    update finance.payment_schedules
    set status = 'paid', updated_at = now()
    where id = p_payment_schedule_id;
  end if;

  perform core.publish_domain_event(
    p_invoice_id, 'invoice', 'PaymentRecorded',
    jsonb_build_object(
      'invoice_id', p_invoice_id, 'payment_id', v_payment_id, 'amount', p_amount, 'method', p_method,
      'new_amount_paid', v_new_amount_paid, 'new_status', v_new_status
    ),
    'finance', v_invoice.company_id, v_invoice.branch_id, p_correlation_id, v_actor
  );

  return v_payment_id;
end;
$$;

grant execute on function finance.record_payment(uuid, numeric, text, text, uuid, uuid) to authenticated;

create or replace function finance.cancel_invoice(
  p_invoice_id     uuid,
  p_reason         text,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = finance, core, public
as $$
declare
  v_invoice finance.invoices%rowtype;
  v_actor uuid;
begin
  if not core.current_role_has_permission('finance.invoice.cancel') then
    raise exception 'Missing permission: finance.invoice.cancel';
  end if;

  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'A reason is required to cancel an Invoice.';
  end if;

  v_actor := core.current_user_id();

  select * into v_invoice from finance.invoices where id = p_invoice_id for update;

  if not found then
    raise exception 'Invoice % not found, or not visible to you.', p_invoice_id;
  end if;

  if v_invoice.status in ('paid', 'cancelled') then
    raise exception 'Invoice % is already % and cannot be cancelled.', p_invoice_id, v_invoice.status;
  end if;

  if v_invoice.amount_paid > 0 then
    raise exception 'Invoice % has recorded payments and cannot be cancelled -- issue a credit note process instead (not yet built).', p_invoice_id;
  end if;

  update finance.invoices
  set status = 'cancelled', updated_at = now(), updated_by = v_actor
  where id = p_invoice_id;

  if not found then
    raise exception 'Not permitted to cancel Invoice %, or it no longer exists.', p_invoice_id;
  end if;

  perform core.publish_domain_event(
    p_invoice_id, 'invoice', 'InvoiceCancelled',
    jsonb_build_object('invoice_id', p_invoice_id, 'reason', p_reason),
    'finance', v_invoice.company_id, v_invoice.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function finance.cancel_invoice(uuid, text, uuid) to authenticated;

insert into core.permissions (code, module, action, description) values
  ('finance.invoice.cancel', 'finance', 'update', 'Cancel an unpaid Invoice, with a reason');

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  p.code = 'finance.invoice.cancel'
  and r.name in ('finance', 'branch_manager', 'ceo', 'super_admin');
