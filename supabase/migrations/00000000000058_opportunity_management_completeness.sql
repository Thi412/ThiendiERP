-- ============================================================================
-- Migration 058: Opportunity Management completeness (CRM Core phase,
-- Milestone 3). Refs: CRM_IMPLEMENTATION_PLAN.md Milestone 3.
--
-- Two small, additive columns (approved as part of this milestone's
-- explicit "Expected close date" and "Notes" scope on Opportunity Detail):
--   - expected_close_date date  — a plain nullable date, editable directly
--                                 on the Opportunity, same minimal-scope
--                                 reasoning as Lead's tags/next_follow_up_at
--                                 in Milestone 2.
--   - notes text                — free-text notes, matching crm.leads'
--                                 own existing `notes` column shape.
--
-- CONCURRENCY: every stage-transition function below acquires `SELECT ...
-- FOR UPDATE` on the Opportunity row before validating the transition —
-- proactively applying the exact lesson from the Checklist Engine's own
-- verified concurrency fix (SECURITY_REVIEW.md section 2.4) rather than
-- waiting to discover the same class of bug through testing again.
-- crm.mark_opportunity_lost() was already safe (its guard was baked
-- directly into the UPDATE's WHERE clause, not a separate stale-read
-- check) — FOR UPDATE is still added here for consistency with its two
-- siblings, now that this migration touches it anyway to add the audit
-- log and event publish.
-- ============================================================================

alter table crm.opportunities add column expected_close_date date;
alter table crm.opportunities add column notes text;

-- ----------------------------------------------------------------------------
-- crm.update_opportunity_stage() — rewritten: FOR UPDATE lock, a same-stage
-- no-op guard, an audit.audit_logs entry, and OpportunityStageChanged via
-- core.publish_domain_event() with both correlation_id and actor_id.
-- ----------------------------------------------------------------------------
drop function if exists crm.update_opportunity_stage(uuid, text);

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
    raise exception 'Opportunity % is already % — a closed Opportunity cannot be moved between stages.',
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
    'crm', v_opportunity.company_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function crm.update_opportunity_stage(uuid, text, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- crm.mark_opportunity_won() — same FOR UPDATE + audit log + event
-- treatment. The existing downstream Quotation->Contract upsert logic is
-- UNCHANGED (out of this milestone's scope — Contract Lifecycle is
-- explicitly excluded).
-- ----------------------------------------------------------------------------
drop function if exists crm.mark_opportunity_won(uuid);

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
    'crm', v_opportunity.company_id, p_correlation_id, v_actor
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

-- ----------------------------------------------------------------------------
-- crm.mark_opportunity_lost() — was already race-safe (guard baked into
-- the UPDATE's own WHERE clause); FOR UPDATE added for consistency, plus
-- the same audit log + event treatment.
-- ----------------------------------------------------------------------------
drop function if exists crm.mark_opportunity_lost(uuid, text);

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
    'crm', v_opportunity.company_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function crm.mark_opportunity_lost(uuid, text, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- crm.opportunity.reassign — new permission, manager-level only (same
-- shape as crm.lead.reassign, migration 056).
-- ----------------------------------------------------------------------------
insert into core.permissions (code, module, action, description) values
  ('crm.opportunity.reassign', 'crm', 'update', 'Reassign an Opportunity to a different Sales Consultant');

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  p.code = 'crm.opportunity.reassign'
  and r.name in ('sales_manager', 'branch_manager', 'ceo', 'super_admin');

-- ----------------------------------------------------------------------------
-- crm.reassign_opportunity() — mirrors crm.reassign_lead() exactly.
-- ----------------------------------------------------------------------------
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
    'crm', v_opportunity.company_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function crm.reassign_opportunity(uuid, uuid, uuid) to authenticated;
