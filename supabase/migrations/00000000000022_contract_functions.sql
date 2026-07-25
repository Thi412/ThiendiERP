-- ============================================================================
-- Migration 022: Contract lifecycle functions.
-- Refs: SRS-015 (amended), PROJECT_DOCUMENTATION.md §7.3 (Automation Rules).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- crm.upsert_draft_contract() — the shared "prepare a draft Contract" logic
-- both OpportunityWon and QuotationAccepted are allowed to trigger
-- (PROJECT_DOCUMENTATION.md §7.3). This round only wires it up from
-- crm.accept_quotation() (below) — there is no "mark Opportunity Won"
-- action yet (that belongs to the Opportunity Pipeline Board, SRS-011,
-- still future work), but this function is written to be safely callable
-- from both without ever producing two Contracts for one Opportunity.
--
-- Idempotent by design: if a draft already exists, its line items are
-- replaced (never duplicated) as long as it hasn't moved past 'draft' yet.
-- Once a Contract has progressed beyond 'draft' (someone started working
-- on it), this function intentionally does NOT touch it further — the
-- deal's paperwork is already in motion and should not be silently
-- rewritten out from under whoever is handling it.
-- ----------------------------------------------------------------------------
create or replace function crm.upsert_draft_contract(
  p_opportunity_id uuid,
  p_items          jsonb
)
returns uuid  -- the contract_id (new or existing)
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_opportunity   crm.opportunities%rowtype;
  v_contract      crm.contracts%rowtype;
  v_contract_id   uuid;
  v_item          jsonb;
  v_line_total    numeric(14, 2);
  v_total         numeric(14, 2) := 0;
begin
  select * into v_opportunity from crm.opportunities where id = p_opportunity_id;

  if not found then
    raise exception 'Opportunity % not found, or not visible to the current user.', p_opportunity_id;
  end if;

  select * into v_contract from crm.contracts where opportunity_id = p_opportunity_id;

  if not found then
    insert into crm.contracts (company_id, branch_id, opportunity_id, status, assigned_to, created_by)
    values (v_opportunity.company_id, v_opportunity.branch_id, p_opportunity_id, 'draft', v_opportunity.assigned_to, core.current_user_id())
    returning id into v_contract_id;
  elsif v_contract.status = 'draft' then
    v_contract_id := v_contract.id;
  else
    -- Already past draft — do not touch it. Return its id so the caller
    -- (crm.accept_quotation()) can still link/report on it if useful, but
    -- take no further action.
    return v_contract.id;
  end if;

  -- Replace line items wholesale (never duplicate) — safe because we only
  -- reach here for a contract still in 'draft'.
  delete from crm.contract_items where contract_id = v_contract_id;

  if p_items is not null then
    for v_item in select * from jsonb_array_elements(p_items)
    loop
      v_line_total := (v_item->>'quantity')::numeric * (v_item->>'unit_price')::numeric;
      v_total := v_total + v_line_total;

      insert into crm.contract_items (
        contract_id, product_name, description, quantity, unit_price, line_total, product_type, sort_order
      ) values (
        v_contract_id,
        v_item->>'product_name',
        v_item->>'description',
        (v_item->>'quantity')::numeric,
        (v_item->>'unit_price')::numeric,
        v_line_total,
        coalesce(v_item->>'product_type', 'other'),
        coalesce((v_item->>'sort_order')::int, 0)
      );
    end loop;
  end if;

  update crm.contracts set total_value = v_total, updated_at = now() where id = v_contract_id;

  return v_contract_id;
end;
$$;

grant execute on function crm.upsert_draft_contract(uuid, jsonb) to authenticated;

-- ----------------------------------------------------------------------------
-- Fill in crm.accept_quotation()'s TODO (migration 018): Quotation Accepted
-- now prepares/updates the draft Contract, copying the accepted Quotation's
-- own line items — still ONLY a draft, per PROJECT_DOCUMENTATION.md §7.3;
-- no Invoice/Student/Immigration Case is created here.
-- ----------------------------------------------------------------------------
create or replace function crm.accept_quotation(p_quotation_id uuid)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_quotation crm.quotations%rowtype;
  v_items     jsonb;
begin
  if not core.current_role_has_permission('crm.quotation.accept') then
    raise exception 'Missing permission: crm.quotation.accept';
  end if;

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

  select jsonb_agg(jsonb_build_object(
    'product_name', product_name,
    'description', description,
    'quantity', quantity,
    'unit_price', unit_price,
    'product_type', product_type,
    'sort_order', sort_order
  )) into v_items
  from crm.quotation_items
  where quotation_id = p_quotation_id;

  perform crm.upsert_draft_contract(v_quotation.opportunity_id, v_items);
end;
$$;

-- ----------------------------------------------------------------------------
-- Contract lifecycle transitions. Each is a separate small function with
-- its own explicit status guard — same rationale as
-- crm.send_quotation()/crm.reject_quotation() (migration 018): every
-- transition's legal preconditions stay explicit and reviewable, rather
-- than one generic "update status" RPC.
-- ----------------------------------------------------------------------------
create or replace function crm.submit_contract_for_approval(p_contract_id uuid)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
begin
  -- Explicit permission check: the contracts_update RLS policy (migration
  -- 021) only gates on the coarser crm.contract.view + ownership — it does
  -- not know which specific transition is being attempted. Each transition
  -- function must check its own specific permission itself, or (as real
  -- testing against Postgres caught) anyone who can merely VIEW a Contract
  -- can also drive every transition on it.
  if not core.current_role_has_permission('crm.contract.submit_approval') then
    raise exception 'Missing permission: crm.contract.submit_approval';
  end if;

  update crm.contracts
  set status = 'pending_approval', updated_at = now(), updated_by = core.current_user_id()
  where id = p_contract_id
    and status in ('draft', 'internal_review');

  if not found then
    raise exception 'Contract % cannot be submitted for approval from its current status, or is not visible to you.', p_contract_id;
  end if;
end;
$$;

grant execute on function crm.submit_contract_for_approval(uuid) to authenticated;

create or replace function crm.approve_contract(p_contract_id uuid)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
begin
  if not core.current_role_has_permission('crm.contract.approve') then
    raise exception 'Missing permission: crm.contract.approve';
  end if;

  update crm.contracts
  set status = 'approved', updated_at = now(), updated_by = core.current_user_id()
  where id = p_contract_id
    and status = 'pending_approval';

  if not found then
    raise exception 'Contract % cannot be approved from its current status, or is not visible to you.', p_contract_id;
  end if;
end;
$$;

grant execute on function crm.approve_contract(uuid) to authenticated;

create or replace function crm.send_contract(p_contract_id uuid)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_contract_number text;
begin
  if not core.current_role_has_permission('crm.contract.send') then
    raise exception 'Missing permission: crm.contract.send';
  end if;

  -- Assigned once, the first time a Contract is sent — never regenerated.
  v_contract_number := 'CT-' || to_char(now(), 'YYYY') || '-' || lpad((floor(random() * 999999))::text, 6, '0');

  update crm.contracts
  set status = 'sent',
      contract_number = coalesce(contract_number, v_contract_number),
      updated_at = now(), updated_by = core.current_user_id()
  where id = p_contract_id
    and status = 'approved';

  if not found then
    raise exception 'Contract % cannot be sent from its current status, or is not visible to you.', p_contract_id;
  end if;
end;
$$;

grant execute on function crm.send_contract(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- crm.mark_contract_signed() — THE endpoint of the canonical lifecycle.
-- The ONLY function in the whole codebase that publishes ContractSigned
-- (PROJECT_DOCUMENTATION.md §7.3, §8.2). CRM does not create an Invoice,
-- Student, or Immigration Case here or anywhere else — Finance, Education,
-- and Immigration will each subscribe to this event once those modules
-- exist. Until then, the event lands in core.domain_events with no
-- registered handler (the event-dispatcher's documented "left pending"
-- behavior, supabase/functions/event-dispatcher/index.ts) — which is
-- correct, not a bug: nothing should silently happen until a real
-- subscriber is built.
-- ----------------------------------------------------------------------------
create or replace function crm.mark_contract_signed(p_contract_id uuid, p_signed_by_name text)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_contract  crm.contracts%rowtype;
  v_opportunity crm.opportunities%rowtype;
  v_lead      crm.leads%rowtype;
  v_items     jsonb;
  v_seq       bigint;
begin
  if not core.current_role_has_permission('crm.contract.sign') then
    raise exception 'Missing permission: crm.contract.sign';
  end if;

  if p_signed_by_name is null or length(trim(p_signed_by_name)) = 0 then
    raise exception 'The customer''s signed name is required to mark a Contract as Signed.';
  end if;

  select * into v_contract from crm.contracts where id = p_contract_id;

  if not found then
    raise exception 'Contract % not found, or not visible to the current user.', p_contract_id;
  end if;

  if v_contract.status <> 'sent' then
    raise exception
      'Contract % cannot be signed from status "%": only sent may transition to signed.',
      p_contract_id, v_contract.status;
  end if;

  update crm.contracts
  set status = 'signed', signed_at = now(), signed_by_name = p_signed_by_name,
      updated_at = now(), updated_by = core.current_user_id()
  where id = p_contract_id;

  if not found then
    raise exception 'Not permitted to sign Contract %, or it no longer exists.', p_contract_id;
  end if;

  select jsonb_agg(jsonb_build_object(
    'product_name', product_name, 'quantity', quantity, 'unit_price', unit_price,
    'line_total', line_total, 'product_type', product_type
  )) into v_items
  from crm.contract_items
  where contract_id = p_contract_id;

  select * into v_opportunity from crm.opportunities where id = v_contract.opportunity_id;

  -- Customer contact info, sourced from the originating Lead — the closest
  -- stand-in for a real crm.customers record until SRS-012's future round.
  -- If the Opportunity was opened manually against a Customer directly
  -- (PROJECT_DOCUMENTATION.md §7.2's Alumni exception — not yet reachable
  -- from any UI action, but the schema already allows lead_id to be null),
  -- these fields are simply null and the subscriber falls back to
  -- signed_by_name (always populated, checked above).
  if v_opportunity.lead_id is not null then
    select * into v_lead from crm.leads where id = v_opportunity.lead_id;
  end if;

  select coalesce(max(sequence_number), 0) + 1 into v_seq
  from core.domain_events where aggregate_id = p_contract_id;

  -- The master Event Catalog (PROJECT_DOCUMENTATION.md §8.2). Payload
  -- includes opportunity_id/lead_id as the closest stand-in for
  -- customer_id until crm.customers exists (SRS-012's future round).
  -- company_id/branch_id are included so subscribers (Finance, Education,
  -- Immigration) never need to query CRM's own tables just to learn basic
  -- tenant-scoping info — the event payload is self-sufficient, which is
  -- what makes the module boundary (PROJECT_DOCUMENTATION.md §6) real
  -- rather than something a subscriber quietly works around.
  insert into core.domain_events (
    aggregate_id, aggregate_type, event_name, payload, sequence_number, published_by_module, company_id
  ) values (
    p_contract_id, 'contract', 'ContractSigned',
    jsonb_build_object(
      'contract_id', p_contract_id,
      'opportunity_id', v_contract.opportunity_id,
      'company_id', v_contract.company_id,
      'branch_id', v_contract.branch_id,
      'total_value', v_contract.total_value,
      'currency', v_contract.currency,
      'line_items', coalesce(v_items, '[]'::jsonb),
      'customer_name', coalesce(v_lead.full_name, p_signed_by_name),
      'customer_email', v_lead.email,
      'customer_phone', v_lead.phone,
      'assigned_to', v_opportunity.assigned_to
    ),
    v_seq, 'crm', v_contract.company_id
  );
end;
$$;

grant execute on function crm.mark_contract_signed(uuid, text) to authenticated;
