-- ============================================================================
-- Migration 038: Opportunity stage transition functions.
-- Refs: SRS-011 (Opportunity Pipeline Board, amended), SRS-013 (Opportunity
-- Management, amended) §4, §23, PROJECT_DOCUMENTATION.md §7.1, §7.3.
--
-- Canonical Opportunity stages: Open -> Proposal -> Negotiation ->
-- Verbal Agreement -> Won, or Lost (with a mandatory reason) from any
-- non-terminal stage. Every function explicitly checks
-- crm.opportunity.update (migration 037) — applying the "action-specific
-- permission, not just the coarse view/RLS floor" pattern from the very
-- first function this round, not after a bug is found.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- crm.update_opportunity_stage() — moves between the four non-terminal
-- stages only (Open/Proposal/Negotiation/Verbal Agreement). Won and Lost
-- each have their own function below, since both have side effects this
-- simple status swap does not.
-- ----------------------------------------------------------------------------
create or replace function crm.update_opportunity_stage(p_opportunity_id uuid, p_new_status text)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_opportunity crm.opportunities%rowtype;
begin
  if not core.current_role_has_permission('crm.opportunity.update') then
    raise exception 'Missing permission: crm.opportunity.update';
  end if;

  if p_new_status not in ('open', 'proposal', 'negotiation', 'verbal_agreement') then
    raise exception
      'Invalid target stage "%": use crm.mark_opportunity_won() or crm.mark_opportunity_lost() for those transitions.',
      p_new_status;
  end if;

  select * into v_opportunity from crm.opportunities where id = p_opportunity_id;

  if not found then
    raise exception 'Opportunity % not found, or not visible to the current user.', p_opportunity_id;
  end if;

  if v_opportunity.status not in ('open', 'proposal', 'negotiation', 'verbal_agreement') then
    raise exception 'Opportunity % is already % — a closed Opportunity cannot be moved between stages.',
      p_opportunity_id, v_opportunity.status;
  end if;

  update crm.opportunities
  set status = p_new_status, updated_at = now(), updated_by = core.current_user_id()
  where id = p_opportunity_id;

  if not found then
    raise exception 'Not permitted to update Opportunity %, or it no longer exists.', p_opportunity_id;
  end if;
end;
$$;

grant execute on function crm.update_opportunity_stage(uuid, text) to authenticated;

-- ----------------------------------------------------------------------------
-- crm.mark_opportunity_won() — PROJECT_DOCUMENTATION.md §7.3: "Opportunity
-- Won creates ONLY a draft Contract if none exists yet... pre-filled from
-- the Opportunity's products/line items." This codebase has no separate
-- "Opportunity products" concept — line items live on Quotations — so the
-- most recent Quotation for this Opportunity (preferring an Accepted one,
-- falling back to the latest by version) is used as the source, via the
-- exact same crm.upsert_draft_contract() function crm.accept_quotation()
-- already calls (migration 022/026's shared logic — never a second,
-- diverging implementation of "prepare a draft Contract").
-- ----------------------------------------------------------------------------
create or replace function crm.mark_opportunity_won(p_opportunity_id uuid)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_opportunity crm.opportunities%rowtype;
  v_quotation_id uuid;
  v_items jsonb;
begin
  if not core.current_role_has_permission('crm.opportunity.update') then
    raise exception 'Missing permission: crm.opportunity.update';
  end if;

  select * into v_opportunity from crm.opportunities where id = p_opportunity_id;

  if not found then
    raise exception 'Opportunity % not found, or not visible to the current user.', p_opportunity_id;
  end if;

  if v_opportunity.status in ('won', 'lost') then
    raise exception 'Opportunity % is already %.', p_opportunity_id, v_opportunity.status;
  end if;

  update crm.opportunities
  set status = 'won', updated_at = now(), updated_by = core.current_user_id()
  where id = p_opportunity_id;

  if not found then
    raise exception 'Not permitted to update Opportunity %, or it no longer exists.', p_opportunity_id;
  end if;

  -- Prefer an Accepted Quotation; otherwise, the most recent version.
  select id into v_quotation_id from crm.quotations
  where opportunity_id = p_opportunity_id and status = 'accepted'
  order by version desc limit 1;

  if v_quotation_id is null then
    select id into v_quotation_id from crm.quotations
    where opportunity_id = p_opportunity_id
    order by version desc limit 1;
  end if;

  if v_quotation_id is not null then
    select jsonb_agg(jsonb_build_object(
      'product_name', product_name, 'description', description, 'quantity', quantity,
      'unit_price', unit_price, 'product_type', product_type, 'sort_order', sort_order
    )) into v_items
    from crm.quotation_items
    where quotation_id = v_quotation_id;
  end if;

  -- Same upsert crm.accept_quotation() uses (migration 022/026) — if that
  -- function already prepared a draft Contract for this Opportunity, this
  -- call updates the SAME row (never a duplicate), per the "upsert, never
  -- insert-only" guarantee documented on crm.upsert_draft_contract() itself.
  perform crm.upsert_draft_contract(p_opportunity_id, coalesce(v_items, '[]'::jsonb));
end;
$$;

grant execute on function crm.mark_opportunity_won(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- crm.mark_opportunity_lost() — terminal, requires a reason (matching
-- crm.reject_quotation()'s identical requirement, migration 018).
-- ----------------------------------------------------------------------------
create or replace function crm.mark_opportunity_lost(p_opportunity_id uuid, p_reason text)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
begin
  if not core.current_role_has_permission('crm.opportunity.update') then
    raise exception 'Missing permission: crm.opportunity.update';
  end if;

  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'A reason is required to mark an Opportunity as Lost.';
  end if;

  update crm.opportunities
  set status = 'lost', lost_reason = p_reason, updated_at = now(), updated_by = core.current_user_id()
  where id = p_opportunity_id
    and status not in ('won', 'lost');

  if not found then
    raise exception 'Opportunity % cannot be marked Lost from its current status, or is not visible to you.', p_opportunity_id;
  end if;
end;
$$;

grant execute on function crm.mark_opportunity_lost(uuid, text) to authenticated;
