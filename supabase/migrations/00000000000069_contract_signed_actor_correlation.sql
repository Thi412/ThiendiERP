-- ============================================================================
-- Migration 069: crm.mark_contract_signed() predates the correlation_id/
-- actor_id convention entirely (from the original Phase 2 Contract round,
-- before Milestone 2's foundation work) -- migration 00000000000064's
-- branch_id security patch touched this function but only added
-- branch_id, not actor_id/correlation_id, since that was outside that
-- migration's specific scope. Found while verifying Milestone 7 (Contract
-- Lifecycle): ContractSigned -- one of the most significant events in the
-- whole system -- was publishing with a NULL actor_id even though a real
-- person always performs the sign action. Fixed here, in-scope since this
-- milestone is already rewriting this exact function's neighbors.
-- ============================================================================

drop function if exists crm.mark_contract_signed(uuid, text);

create or replace function crm.mark_contract_signed(
  p_contract_id     uuid,
  p_signed_by_name  text,
  p_correlation_id  uuid default null
)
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
  v_actor     uuid;
begin
  if not core.current_role_has_permission('crm.contract.sign') then
    raise exception 'Missing permission: crm.contract.sign';
  end if;

  if p_signed_by_name is null or length(trim(p_signed_by_name)) = 0 then
    raise exception 'The customer''s signed name is required to mark a Contract as Signed.';
  end if;

  v_actor := core.current_user_id();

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
      updated_at = now(), updated_by = v_actor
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

  if v_opportunity.lead_id is not null then
    select * into v_lead from crm.leads where id = v_opportunity.lead_id;
  end if;

  select coalesce(max(sequence_number), 0) + 1 into v_seq
  from core.domain_events where aggregate_id = p_contract_id;

  insert into core.domain_events (
    aggregate_id, aggregate_type, event_name, payload, sequence_number, published_by_module,
    company_id, branch_id, correlation_id, actor_id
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
    v_seq, 'crm', v_contract.company_id, v_contract.branch_id,
    coalesce(p_correlation_id, gen_random_uuid()), v_actor
  );
end;
$$;

grant execute on function crm.mark_contract_signed(uuid, text, uuid) to authenticated;
