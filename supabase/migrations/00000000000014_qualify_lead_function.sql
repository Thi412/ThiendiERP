-- ============================================================================
-- Migration 014: crm.qualify_lead() — the canonical Lead -> Opportunity
-- transition, PROJECT_DOCUMENTATION.md §7.2:
-- "An Opportunity is created automatically, exactly once per Lead, the
-- moment that Lead's status transitions to Qualified."
--
-- Same transactional-outbox shape as core.assign_user_role() (migration
-- 010): the state change AND the domain event publish happen in one
-- Postgres transaction, invoked via a single RPC call, running as
-- SECURITY INVOKER so the caller's own RLS/permission context governs
-- whether this is allowed at all — no privileged bypass hiding inside it.
-- ============================================================================

create or replace function crm.qualify_lead(p_lead_id uuid)
returns uuid  -- returns the new opportunity_id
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
  -- Explicit permission check: crm.leads' UPDATE RLS policy (migration 013)
  -- only gates on the coarser crm.lead.update + ownership. A role holding
  -- crm.lead.update but deliberately NOT crm.lead.qualify (e.g. a future
  -- "can edit fields but not advance the pipeline" role) must still be
  -- blocked here — discovered as a live bug in the analogous Contract
  -- functions during this round's testing and fixed consistently across
  -- Lead/Quotation/Contract.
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

  -- The update itself is still governed by crm.leads' own RLS policy
  -- (migration 013) because this function is SECURITY INVOKER — a caller
  -- without crm.lead.qualify... note: qualify uses the same 'update'
  -- permission/ownership gate as any other Lead edit (crm.lead.update),
  -- since qualifying is fundamentally an update to the Lead's own status.
  update crm.leads
  set status = 'qualified', updated_at = now(), updated_by = core.current_user_id()
  where id = p_lead_id;

  if not found then
    raise exception 'Not permitted to qualify Lead %, or it no longer exists.', p_lead_id;
  end if;

  -- Create exactly one Opportunity (SRS-013 §1, PROJECT_DOCUMENTATION.md §7.2).
  insert into crm.opportunities (
    company_id, branch_id, lead_id, name, assigned_to, created_by
  ) values (
    v_lead.company_id,
    v_lead.branch_id,
    v_lead.id,
    v_lead.full_name || ' — Opportunity',
    v_lead.assigned_to,
    core.current_user_id()
  )
  returning id into v_opportunity_id;

  -- Publish both events from the master Event Catalog
  -- (PROJECT_DOCUMENTATION.md §8.2) — Dashboard/AI Gateway/Notification may
  -- all subscribe independently; CRM itself does NOT need to re-consume
  -- these asynchronously since the Opportunity was already created
  -- synchronously above, in the same transaction.
  select coalesce(max(sequence_number), 0) + 1 into v_lead_seq
  from core.domain_events where aggregate_id = v_lead.id;

  insert into core.domain_events (
    aggregate_id, aggregate_type, event_name, payload, sequence_number, published_by_module, company_id
  ) values (
    v_lead.id, 'lead', 'LeadQualified',
    jsonb_build_object('lead_id', v_lead.id, 'opportunity_id', v_opportunity_id),
    v_lead_seq, 'crm', v_lead.company_id
  );

  select coalesce(max(sequence_number), 0) + 1 into v_opp_seq
  from core.domain_events where aggregate_id = v_opportunity_id;

  insert into core.domain_events (
    aggregate_id, aggregate_type, event_name, payload, sequence_number, published_by_module, company_id
  ) values (
    v_opportunity_id, 'opportunity', 'OpportunityCreated',
    jsonb_build_object('opportunity_id', v_opportunity_id, 'lead_id', v_lead.id),
    v_opp_seq, 'crm', v_lead.company_id
  );

  return v_opportunity_id;
end;
$$;

grant execute on function crm.qualify_lead(uuid) to authenticated;

comment on function crm.qualify_lead is
  'The one and only path from Lead to Opportunity. Never insert directly '
  'into crm.opportunities from application code to represent a Lead '
  'qualifying — always call this function, so the one-Opportunity-per-Lead '
  'guarantee and the LeadQualified/OpportunityCreated events stay correct '
  'and atomic together.';
