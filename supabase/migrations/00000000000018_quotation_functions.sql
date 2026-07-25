-- ============================================================================
-- Migration 018: crm.create_quotation_draft() — atomically creates a
-- Quotation and its line items, computing totals server-side so the
-- client never has to be trusted to send a correct total.
-- Refs: SRS-014 (amended) §11 (line items), §15 (versioning).
--
-- p_items shape (jsonb array):
--   [{"product_name": "IELTS Prep Course", "description": "...",
--     "quantity": 1, "unit_price": 15000000, "product_type": "education"}, ...]
-- ============================================================================

create or replace function crm.create_quotation_draft(
  p_opportunity_id     uuid,
  p_items              jsonb,
  p_valid_until        date default null,
  p_discount_percent   numeric default 0
)
returns uuid  -- the new quotation_id
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_opportunity     crm.opportunities%rowtype;
  v_quotation_id    uuid;
  v_next_version    int;
  v_item            jsonb;
  v_subtotal        numeric(14, 2) := 0;
  v_line_total      numeric(14, 2);
  v_discount_amount numeric(14, 2);
  v_total_amount    numeric(14, 2);
begin
  select * into v_opportunity from crm.opportunities where id = p_opportunity_id;

  if not found then
    raise exception 'Opportunity % not found, or not visible to the current user.', p_opportunity_id;
  end if;

  if jsonb_array_length(p_items) = 0 then
    raise exception 'A Quotation must have at least one line item.';
  end if;

  select coalesce(max(version), 0) + 1 into v_next_version
  from crm.quotations where opportunity_id = p_opportunity_id;

  insert into crm.quotations (
    company_id, branch_id, opportunity_id, version, status,
    discount_percent, valid_until, assigned_to, created_by
  ) values (
    v_opportunity.company_id, v_opportunity.branch_id, p_opportunity_id, v_next_version, 'draft',
    coalesce(p_discount_percent, 0), p_valid_until, v_opportunity.assigned_to, core.current_user_id()
  )
  returning id into v_quotation_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_line_total := (v_item->>'quantity')::numeric * (v_item->>'unit_price')::numeric;
    v_subtotal := v_subtotal + v_line_total;

    insert into crm.quotation_items (
      quotation_id, product_name, description, quantity, unit_price, line_total, product_type, sort_order
    ) values (
      v_quotation_id,
      v_item->>'product_name',
      v_item->>'description',
      (v_item->>'quantity')::numeric,
      (v_item->>'unit_price')::numeric,
      v_line_total,
      coalesce(v_item->>'product_type', 'other'),
      coalesce((v_item->>'sort_order')::int, 0)
    );
  end loop;

  v_discount_amount := round(v_subtotal * coalesce(p_discount_percent, 0) / 100, 2);
  v_total_amount := v_subtotal - v_discount_amount;

  update crm.quotations
  set subtotal = v_subtotal, discount_amount = v_discount_amount, total_amount = v_total_amount
  where id = v_quotation_id;

  return v_quotation_id;
end;
$$;

grant execute on function crm.create_quotation_draft(uuid, jsonb, date, numeric) to authenticated;

-- ----------------------------------------------------------------------------
-- crm.accept_quotation() — the one status transition with a documented,
-- deliberately NOT-YET-IMPLEMENTED downstream hook.
--
-- PROJECT_DOCUMENTATION.md §7.3: "QuotationAccepted -> prepare or update
-- (upsert, never duplicate) the same draft Contract... No Invoice, Payment
-- Schedule, Student, or Immigration Case is created at this stage."
--
-- crm.contracts does not exist yet (it arrives in the next round). This
-- function therefore does ONLY the status transition for now — the
-- draft-Contract upsert is a deliberate TODO, not an oversight, and must be
-- added here (not as a separate mechanism) once crm.contracts exists, to
-- keep the "one atomic transaction" guarantee the rest of this lifecycle
-- already has (crm.qualify_lead(), core.assign_user_role()).
-- ----------------------------------------------------------------------------
create or replace function crm.accept_quotation(p_quotation_id uuid)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_quotation crm.quotations%rowtype;
begin
  select * into v_quotation from crm.quotations where id = p_quotation_id;

  if not found then
    raise exception 'Quotation % not found, or not visible to the current user.', p_quotation_id;
  end if;

  if v_quotation.status not in ('sent', 'viewed') then
    raise exception
      'Quotation % cannot be accepted from status "%": only sent/viewed may transition to accepted.',
      p_quotation_id, v_quotation.status;
  end if;

  update crm.quotations
  set status = 'accepted', updated_at = now(), updated_by = core.current_user_id()
  where id = p_quotation_id;

  if not found then
    raise exception 'Not permitted to accept Quotation %, or it no longer exists.', p_quotation_id;
  end if;

  -- TODO (Contract round): upsert a draft crm.contracts row here, keyed on
  -- opportunity_id, pre-filled from this Quotation's line items, and
  -- publish nothing further — Contract Signed remains the only trigger for
  -- Invoice/Student/Immigration Case (PROJECT_DOCUMENTATION.md §7.3).
end;
$$;

grant execute on function crm.accept_quotation(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- crm.send_quotation() / crm.reject_quotation() — the remaining simple
-- status transitions, kept as separate small functions (each with its own
-- explicit status guard) rather than one generic "update status" RPC, so
-- every transition's legal preconditions stay explicit and reviewable.
-- ----------------------------------------------------------------------------
create or replace function crm.send_quotation(p_quotation_id uuid)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
begin
  if not core.current_role_has_permission('crm.quotation.send') then
    raise exception 'Missing permission: crm.quotation.send';
  end if;

  update crm.quotations
  set status = 'sent', updated_at = now(), updated_by = core.current_user_id()
  where id = p_quotation_id
    and status in ('draft', 'approved');

  if not found then
    raise exception 'Quotation % cannot be sent from its current status, or is not visible to you.', p_quotation_id;
  end if;
end;
$$;

grant execute on function crm.send_quotation(uuid) to authenticated;

create or replace function crm.reject_quotation(p_quotation_id uuid, p_reason text)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
begin
  if not core.current_role_has_permission('crm.quotation.reject') then
    raise exception 'Missing permission: crm.quotation.reject';
  end if;

  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'A reason is required to reject a Quotation.';
  end if;

  update crm.quotations
  set status = 'rejected', rejected_reason = p_reason, updated_at = now(), updated_by = core.current_user_id()
  where id = p_quotation_id
    and status in ('sent', 'viewed');

  if not found then
    raise exception 'Quotation % cannot be rejected from its current status, or is not visible to you.', p_quotation_id;
  end if;
end;
$$;

grant execute on function crm.reject_quotation(uuid, text) to authenticated;
