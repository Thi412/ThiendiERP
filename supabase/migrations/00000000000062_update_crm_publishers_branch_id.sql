-- ============================================================================
-- Migration 062: update every crm.* publisher (already using
-- core.publish_domain_event()) to pass p_branch_id -- part of the
-- migration 061 security patch series. Every function already has
-- branch_id available via an already-fetched row or an existing
-- parameter; only the call to publish_domain_event() changes.
-- ============================================================================

drop function if exists crm.create_lead(text, text, text, text, text, uuid, uuid);

create or replace function crm.create_lead(
  p_full_name    text,
  p_phone        text,
  p_email        text,
  p_source       text,
  p_notes        text,
  p_company_id   uuid,
  p_branch_id    uuid
)
returns uuid
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_lead_id uuid;
  v_actor   uuid;
begin
  if not core.current_role_has_permission('crm.lead.create') then
    raise exception 'Missing permission: crm.lead.create';
  end if;

  v_actor := core.current_user_id();

  insert into crm.leads (
    company_id, branch_id, full_name, phone, email, source, notes, assigned_to, created_by
  ) values (
    p_company_id, p_branch_id, p_full_name, p_phone, p_email, p_source, p_notes, v_actor, v_actor
  )
  returning id into v_lead_id;

  perform core.publish_domain_event(
    v_lead_id, 'lead', 'LeadCreated',
    jsonb_build_object('lead_id', v_lead_id, 'full_name', p_full_name, 'source', p_source),
    'crm', p_company_id, p_branch_id, null, v_actor
  );

  return v_lead_id;
end;
$$;

grant execute on function crm.create_lead(text, text, text, text, text, uuid, uuid) to authenticated;

create or replace function crm.reassign_lead(
  p_lead_id        uuid,
  p_new_assigned_to uuid,
  p_correlation_id  uuid default null
)
returns void
language plpgsql
security invoker
set search_path = crm, core, audit, public
as $$
declare
  v_lead  crm.leads%rowtype;
  v_actor uuid;
  v_new_user record;
begin
  if not core.current_role_has_permission('crm.lead.reassign') then
    raise exception 'Missing permission: crm.lead.reassign';
  end if;

  v_actor := core.current_user_id();

  select * into v_lead from crm.leads where id = p_lead_id;

  if not found then
    raise exception 'Lead % not found, or not visible to you.', p_lead_id;
  end if;

  select * into v_new_user from core.users where id = p_new_assigned_to and company_id = v_lead.company_id;

  if not found then
    raise exception 'Target user % is not a valid user in this Lead''s company.', p_new_assigned_to;
  end if;

  if v_lead.assigned_to = p_new_assigned_to then
    raise exception 'Lead % is already assigned to that user.', p_lead_id;
  end if;

  update crm.leads
  set assigned_to = p_new_assigned_to, updated_at = now(), updated_by = v_actor
  where id = p_lead_id;

  if not found then
    raise exception 'Not permitted to reassign Lead %, or it no longer exists.', p_lead_id;
  end if;

  insert into audit.audit_logs (company_id, table_name, record_id, user_id, action, old_data, new_data)
  values (
    v_lead.company_id, 'crm.leads', p_lead_id, v_actor, 'update',
    jsonb_build_object('assigned_to', v_lead.assigned_to),
    jsonb_build_object('assigned_to', p_new_assigned_to)
  );

  perform core.publish_domain_event(
    p_lead_id, 'lead', 'LeadReassigned',
    jsonb_build_object(
      'lead_id', p_lead_id,
      'previous_assigned_to', v_lead.assigned_to,
      'new_assigned_to', p_new_assigned_to
    ),
    'crm', v_lead.company_id, v_lead.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function crm.reassign_lead(uuid, uuid, uuid) to authenticated;

create or replace function crm.update_opportunity_stage(
  p_opportunity_id uuid,
  p_new_status     text,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = crm, core, audit, public
as $$
declare
  v_opportunity crm.opportunities%rowtype;
  v_actor uuid;
begin
  if not core.current_role_has_permission('crm.opportunity.update') then
    raise exception 'Missing permission: crm.opportunity.update';
  end if;

  if p_new_status not in ('open', 'proposal', 'negotiation', 'verbal_agreement') then
    raise exception
      'Invalid target stage "%": use crm.mark_opportunity_won() or crm.mark_opportunity_lost() for those transitions.',
      p_new_status;
  end if;

  v_actor := core.current_user_id();

  select * into v_opportunity from crm.opportunities where id = p_opportunity_id for update;

  if not found then
    raise exception 'Opportunity % not found, or not visible to the current user.', p_opportunity_id;
  end if;

  if v_opportunity.status not in ('open', 'proposal', 'negotiation', 'verbal_agreement') then
    raise exception 'Opportunity % is already % -- a closed Opportunity cannot be moved between stages.',
      p_opportunity_id, v_opportunity.status;
  end if;

  if v_opportunity.status = p_new_status then
    raise exception 'Opportunity % is already in stage "%".', p_opportunity_id, p_new_status;
  end if;

  update crm.opportunities
  set status = p_new_status, updated_at = now(), updated_by = v_actor
  where id = p_opportunity_id;

  if not found then
    raise exception 'Not permitted to update Opportunity %, or it no longer exists.', p_opportunity_id;
  end if;

  insert into audit.audit_logs (company_id, table_name, record_id, user_id, action, old_data, new_data)
  values (
    v_opportunity.company_id, 'crm.opportunities', p_opportunity_id, v_actor, 'update',
    jsonb_build_object('status', v_opportunity.status),
    jsonb_build_object('status', p_new_status)
  );

  perform core.publish_domain_event(
    p_opportunity_id, 'opportunity', 'OpportunityStageChanged',
    jsonb_build_object(
      'opportunity_id', p_opportunity_id,
      'previous_status', v_opportunity.status,
      'new_status', p_new_status
    ),
    'crm', v_opportunity.company_id, v_opportunity.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function crm.update_opportunity_stage(uuid, text, uuid) to authenticated;

create or replace function crm.mark_opportunity_won(
  p_opportunity_id uuid,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = crm, core, audit, public
as $$
declare
  v_opportunity crm.opportunities%rowtype;
  v_quotation_id uuid;
  v_items jsonb;
  v_actor uuid;
begin
  if not core.current_role_has_permission('crm.opportunity.update') then
    raise exception 'Missing permission: crm.opportunity.update';
  end if;

  v_actor := core.current_user_id();

  select * into v_opportunity from crm.opportunities where id = p_opportunity_id for update;

  if not found then
    raise exception 'Opportunity % not found, or not visible to the current user.', p_opportunity_id;
  end if;

  if v_opportunity.status in ('won', 'lost') then
    raise exception 'Opportunity % is already %.', p_opportunity_id, v_opportunity.status;
  end if;

  update crm.opportunities
  set status = 'won', updated_at = now(), updated_by = v_actor
  where id = p_opportunity_id;

  if not found then
    raise exception 'Not permitted to update Opportunity %, or it no longer exists.', p_opportunity_id;
  end if;

  insert into audit.audit_logs (company_id, table_name, record_id, user_id, action, old_data, new_data)
  values (
    v_opportunity.company_id, 'crm.opportunities', p_opportunity_id, v_actor, 'update',
    jsonb_build_object('status', v_opportunity.status),
    jsonb_build_object('status', 'won')
  );

  perform core.publish_domain_event(
    p_opportunity_id, 'opportunity', 'OpportunityWon',
    jsonb_build_object('opportunity_id', p_opportunity_id, 'previous_status', v_opportunity.status),
    'crm', v_opportunity.company_id, v_opportunity.branch_id, p_correlation_id, v_actor
  );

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
      'product_name', qi.product_name, 'quantity', qi.quantity, 'unit_price', qi.unit_price,
      'product_type', qi.product_type
    )) into v_items
    from crm.quotation_items qi where qi.quotation_id = v_quotation_id;
  else
    v_items := '[]'::jsonb;
  end if;

  perform crm.upsert_draft_contract(p_opportunity_id, coalesce(v_items, '[]'::jsonb));
end;
$$;

grant execute on function crm.mark_opportunity_won(uuid, uuid) to authenticated;

create or replace function crm.mark_opportunity_lost(
  p_opportunity_id uuid,
  p_reason         text,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = crm, core, audit, public
as $$
declare
  v_opportunity crm.opportunities%rowtype;
  v_actor uuid;
begin
  if not core.current_role_has_permission('crm.opportunity.update') then
    raise exception 'Missing permission: crm.opportunity.update';
  end if;

  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'A reason is required to mark an Opportunity as Lost.';
  end if;

  v_actor := core.current_user_id();

  select * into v_opportunity from crm.opportunities where id = p_opportunity_id for update;

  if not found then
    raise exception 'Opportunity % not found, or not visible to you.', p_opportunity_id;
  end if;

  update crm.opportunities
  set status = 'lost', lost_reason = p_reason, updated_at = now(), updated_by = v_actor
  where id = p_opportunity_id
    and status not in ('won', 'lost');

  if not found then
    raise exception 'Opportunity % cannot be marked Lost from its current status, or is not visible to you.', p_opportunity_id;
  end if;

  insert into audit.audit_logs (company_id, table_name, record_id, user_id, action, old_data, new_data)
  values (
    v_opportunity.company_id, 'crm.opportunities', p_opportunity_id, v_actor, 'update',
    jsonb_build_object('status', v_opportunity.status),
    jsonb_build_object('status', 'lost', 'lost_reason', p_reason)
  );

  perform core.publish_domain_event(
    p_opportunity_id, 'opportunity', 'OpportunityLost',
    jsonb_build_object('opportunity_id', p_opportunity_id, 'previous_status', v_opportunity.status, 'reason', p_reason),
    'crm', v_opportunity.company_id, v_opportunity.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function crm.mark_opportunity_lost(uuid, text, uuid) to authenticated;

create or replace function crm.reassign_opportunity(
  p_opportunity_id  uuid,
  p_new_assigned_to uuid,
  p_correlation_id  uuid default null
)
returns void
language plpgsql
security invoker
set search_path = crm, core, audit, public
as $$
declare
  v_opportunity crm.opportunities%rowtype;
  v_actor uuid;
  v_new_user record;
begin
  if not core.current_role_has_permission('crm.opportunity.reassign') then
    raise exception 'Missing permission: crm.opportunity.reassign';
  end if;

  v_actor := core.current_user_id();

  select * into v_opportunity from crm.opportunities where id = p_opportunity_id for update;

  if not found then
    raise exception 'Opportunity % not found, or not visible to you.', p_opportunity_id;
  end if;

  select * into v_new_user from core.users where id = p_new_assigned_to and company_id = v_opportunity.company_id;

  if not found then
    raise exception 'Target user % is not a valid user in this Opportunity''s company.', p_new_assigned_to;
  end if;

  if v_opportunity.assigned_to = p_new_assigned_to then
    raise exception 'Opportunity % is already assigned to that user.', p_opportunity_id;
  end if;

  update crm.opportunities
  set assigned_to = p_new_assigned_to, updated_at = now(), updated_by = v_actor
  where id = p_opportunity_id;

  if not found then
    raise exception 'Not permitted to reassign Opportunity %, or it no longer exists.', p_opportunity_id;
  end if;

  insert into audit.audit_logs (company_id, table_name, record_id, user_id, action, old_data, new_data)
  values (
    v_opportunity.company_id, 'crm.opportunities', p_opportunity_id, v_actor, 'update',
    jsonb_build_object('assigned_to', v_opportunity.assigned_to),
    jsonb_build_object('assigned_to', p_new_assigned_to)
  );

  perform core.publish_domain_event(
    p_opportunity_id, 'opportunity', 'OpportunityReassigned',
    jsonb_build_object(
      'opportunity_id', p_opportunity_id,
      'previous_assigned_to', v_opportunity.assigned_to,
      'new_assigned_to', p_new_assigned_to
    ),
    'crm', v_opportunity.company_id, v_opportunity.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function crm.reassign_opportunity(uuid, uuid, uuid) to authenticated;
