-- ============================================================================
-- Migration 064: update the four PRE-055 publishers (inline INSERT
-- pattern, never routed through core.publish_domain_event()) to also
-- populate branch_id. Final migration in the 061 security patch series.
-- ============================================================================

-- crm.qualify_lead() -- both LeadQualified and OpportunityCreated get v_lead.branch_id.
create or replace function crm.qualify_lead(p_lead_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_lead              crm.leads%rowtype;
  v_opportunity_id    uuid;
  v_lead_seq          bigint;
  v_opp_seq           bigint;
begin
  if not core.current_role_has_permission('crm.lead.qualify') then
    raise exception 'Missing permission: crm.lead.qualify';
  end if;

  select * into v_lead from crm.leads where id = p_lead_id;

  if not found then
    raise exception 'Lead % not found, or not visible to the current user.', p_lead_id;
  end if;

  if v_lead.status not in ('new', 'contacted', 'consultation') then
    raise exception
      'Lead % cannot be qualified from status "%": only new/contacted/consultation may transition to qualified.',
      p_lead_id, v_lead.status;
  end if;

  update crm.leads
  set status = 'qualified', updated_at = now(), updated_by = core.current_user_id()
  where id = p_lead_id;

  if not found then
    raise exception 'Not permitted to qualify Lead %, or it no longer exists.', p_lead_id;
  end if;

  insert into crm.opportunities (
    company_id, branch_id, lead_id, name, assigned_to, created_by
  ) values (
    v_lead.company_id,
    v_lead.branch_id,
    v_lead.id,
    v_lead.full_name || ' -- Opportunity',
    v_lead.assigned_to,
    core.current_user_id()
  )
  returning id into v_opportunity_id;

  select coalesce(max(sequence_number), 0) + 1 into v_lead_seq
  from core.domain_events where aggregate_id = v_lead.id;

  insert into core.domain_events (
    aggregate_id, aggregate_type, event_name, payload, sequence_number, published_by_module, company_id, branch_id
  ) values (
    v_lead.id, 'lead', 'LeadQualified',
    jsonb_build_object('lead_id', v_lead.id, 'opportunity_id', v_opportunity_id),
    v_lead_seq, 'crm', v_lead.company_id, v_lead.branch_id
  );

  select coalesce(max(sequence_number), 0) + 1 into v_opp_seq
  from core.domain_events where aggregate_id = v_opportunity_id;

  insert into core.domain_events (
    aggregate_id, aggregate_type, event_name, payload, sequence_number, published_by_module, company_id, branch_id
  ) values (
    v_opportunity_id, 'opportunity', 'OpportunityCreated',
    jsonb_build_object('opportunity_id', v_opportunity_id, 'lead_id', v_lead.id),
    v_opp_seq, 'crm', v_lead.company_id, v_lead.branch_id
  );

  return v_opportunity_id;
end;
$$;

grant execute on function crm.qualify_lead(uuid) to authenticated;

-- crm.mark_contract_signed() -- ContractSigned gets v_contract.branch_id
-- (the payload already carried branch_id as a jsonb field for
-- subscribers -- this is the separate, new *column* used for RLS).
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

  if v_opportunity.lead_id is not null then
    select * into v_lead from crm.leads where id = v_opportunity.lead_id;
  end if;

  select coalesce(max(sequence_number), 0) + 1 into v_seq
  from core.domain_events where aggregate_id = p_contract_id;

  insert into core.domain_events (
    aggregate_id, aggregate_type, event_name, payload, sequence_number, published_by_module, company_id, branch_id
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
    v_seq, 'crm', v_contract.company_id, v_contract.branch_id
  );
end;
$$;

grant execute on function crm.mark_contract_signed(uuid, text) to authenticated;

-- documents.verify_checklist_item() -- ChecklistCompleted gets v_instance.branch_id.
-- Touching the frozen Checklist Engine ONLY for this explicitly-approved
-- critical security fix -- no other behavior changes.
create or replace function documents.verify_checklist_item(p_checklist_instance_item_id uuid)
returns void
language plpgsql
security invoker
set search_path = documents, core, public
as $$
declare
  v_item     documents.checklist_instance_items%rowtype;
  v_instance documents.checklist_instances%rowtype;
  v_remaining_required int;
  v_seq bigint;
begin
  if not core.current_role_has_permission('documents.checklist.verify') then
    raise exception 'Missing permission: documents.checklist.verify';
  end if;

  select * into v_item from documents.checklist_instance_items where id = p_checklist_instance_item_id;

  if not found then
    raise exception 'Checklist item % not found, or not visible to you.', p_checklist_instance_item_id;
  end if;

  if v_item.status <> 'uploaded' then
    raise exception 'Checklist item % cannot be verified from status "%": only uploaded may transition to verified.',
      p_checklist_instance_item_id, v_item.status;
  end if;

  update documents.checklist_instance_items
  set status = 'verified', updated_at = now()
  where id = p_checklist_instance_item_id;

  select * into v_instance from documents.checklist_instances where id = v_item.checklist_instance_id;

  if not found then
    raise exception 'Checklist instance % not found, or not visible to you.', v_item.checklist_instance_id;
  end if;

  select count(*) into v_remaining_required
  from documents.checklist_instance_items
  where checklist_instance_id = v_instance.id
    and is_required
    and status <> 'verified';

  if v_remaining_required = 0 then
    update documents.checklist_instances
    set status = 'completed', updated_at = now()
    where id = v_instance.id;

    if not found then
      raise exception 'Not permitted to complete checklist instance %, or it no longer exists.', v_instance.id;
    end if;

    select coalesce(max(sequence_number), 0) + 1 into v_seq
    from core.domain_events where aggregate_id = v_instance.id;

    insert into core.domain_events (
      aggregate_id, aggregate_type, event_name, payload, sequence_number, published_by_module, company_id, branch_id
    ) values (
      v_instance.id, 'checklist_instance', 'ChecklistCompleted',
      jsonb_build_object(
        'checklist_instance_id', v_instance.id, 'module', v_instance.module,
        'owner_type', v_instance.owner_type, 'owner_id', v_instance.owner_id
      ),
      v_seq, 'documents', v_instance.company_id, v_instance.branch_id
    );
  end if;
end;
$$;

grant execute on function documents.verify_checklist_item(uuid) to authenticated;

-- core.assign_user_role() -- role_assigned gets the target user's resulting branch_id.
create or replace function core.assign_user_role(
  p_target_user_id uuid,
  p_role_id uuid,
  p_branch_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = core, public
as $$
declare
  v_next_seq bigint;
  v_target_company_id uuid;
  v_target_existing_branch_id uuid;
begin
  select company_id, branch_id into v_target_company_id, v_target_existing_branch_id
  from core.users
  where id = p_target_user_id;

  update core.users
  set
    role_id    = p_role_id,
    branch_id  = coalesce(p_branch_id, branch_id),
    updated_at = now(),
    updated_by = core.current_user_id()
  where id = p_target_user_id;

  if not found then
    raise exception
      'Not permitted to assign a role to this user, or the user does not exist.';
  end if;

  select coalesce(max(sequence_number), 0) + 1 into v_next_seq
  from core.domain_events
  where aggregate_id = p_target_user_id;

  insert into core.domain_events (
    aggregate_id, aggregate_type, event_name, payload,
    sequence_number, published_by_module, company_id, branch_id
  ) values (
    p_target_user_id,
    'user_role_assignment',
    'core.role_assigned',
    jsonb_build_object(
      'user_id', p_target_user_id,
      'role_id', p_role_id,
      'branch_id', p_branch_id
    ),
    v_next_seq,
    'core',
    v_target_company_id,
    coalesce(p_branch_id, v_target_existing_branch_id)
  );
end;
$$;

grant execute on function core.assign_user_role(uuid, uuid, uuid) to authenticated;
