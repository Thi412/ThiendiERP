-- ============================================================================
-- Migration 067: Contract Lifecycle (CRM Core continuation, Milestone 7).
--
-- Closes the previously-identified gap: signed/active/completed/expired/
-- cancelled/terminated exist in crm.contracts' status CHECK constraint but
-- only 'signed' had a function. Adds activate_contract() (signed ->
-- active) and complete_contract() (active -> completed) -- the two
-- transitions with a clear, unambiguous business trigger (a human
-- confirming service delivery started/finished). expired/cancelled/
-- terminated are deliberately still NOT wired -- each needs a real
-- business trigger (e.g. a renewal date passing, an explicit cancellation
-- reason/workflow) that hasn't been specified; wiring them speculatively
-- would be inventing a business rule, which is exactly the class of
-- decision reserved for a stop-and-ask, not something to guess at while
-- moving fast. cancel_contract() IS added, mirroring
-- mark_opportunity_lost()'s existing "requires a reason" pattern, since
-- "cancel a Contract with a reason" is unambiguous in the same way
-- "mark an Opportunity Lost with a reason" already was.
--
-- Also upgrades submit_contract_for_approval()/approve_contract()/
-- send_contract() (pre-dating the FOR UPDATE + event-publishing
-- convention established since Milestone 3) for consistency -- their
-- existing "guard baked into UPDATE...WHERE" pattern was already
-- concurrency-safe (same reasoning already documented for
-- mark_opportunity_lost() historically), so this is a consistency
-- upgrade (adding events/branch_id/correlation_id/actor_id), not a bug
-- fix.
-- ============================================================================

insert into core.permissions (code, module, action, description) values
  ('crm.contract.activate', 'crm', 'update', 'Activate a signed Contract'),
  ('crm.contract.complete', 'crm', 'update', 'Mark an active Contract as Completed'),
  ('crm.contract.cancel',   'crm', 'update', 'Cancel a Contract, with a reason');

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  p.code in ('crm.contract.activate', 'crm.contract.complete', 'crm.contract.cancel')
  and r.name in ('sales_manager', 'branch_manager', 'ceo', 'super_admin');

create or replace function crm.submit_contract_for_approval(
  p_contract_id    uuid,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_contract crm.contracts%rowtype;
  v_actor uuid;
begin
  if not core.current_role_has_permission('crm.contract.submit_approval') then
    raise exception 'Missing permission: crm.contract.submit_approval';
  end if;

  v_actor := core.current_user_id();

  select * into v_contract from crm.contracts where id = p_contract_id for update;

  if not found then
    raise exception 'Contract % not found, or not visible to you.', p_contract_id;
  end if;

  if v_contract.status not in ('draft', 'internal_review') then
    raise exception 'Contract % cannot be submitted for approval from its current status "%".', p_contract_id, v_contract.status;
  end if;

  update crm.contracts
  set status = 'pending_approval', updated_at = now(), updated_by = v_actor
  where id = p_contract_id;

  if not found then
    raise exception 'Not permitted to submit Contract %, or it no longer exists.', p_contract_id;
  end if;

  perform core.publish_domain_event(
    p_contract_id, 'contract', 'ContractSubmittedForApproval',
    jsonb_build_object('contract_id', p_contract_id, 'opportunity_id', v_contract.opportunity_id),
    'crm', v_contract.company_id, v_contract.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function crm.submit_contract_for_approval(uuid, uuid) to authenticated;

create or replace function crm.approve_contract(
  p_contract_id    uuid,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_contract crm.contracts%rowtype;
  v_actor uuid;
begin
  if not core.current_role_has_permission('crm.contract.approve') then
    raise exception 'Missing permission: crm.contract.approve';
  end if;

  v_actor := core.current_user_id();

  select * into v_contract from crm.contracts where id = p_contract_id for update;

  if not found then
    raise exception 'Contract % not found, or not visible to you.', p_contract_id;
  end if;

  if v_contract.status <> 'pending_approval' then
    raise exception 'Contract % cannot be approved from its current status "%".', p_contract_id, v_contract.status;
  end if;

  update crm.contracts
  set status = 'approved', updated_at = now(), updated_by = v_actor
  where id = p_contract_id;

  if not found then
    raise exception 'Not permitted to approve Contract %, or it no longer exists.', p_contract_id;
  end if;

  perform core.publish_domain_event(
    p_contract_id, 'contract', 'ContractApproved',
    jsonb_build_object('contract_id', p_contract_id, 'opportunity_id', v_contract.opportunity_id),
    'crm', v_contract.company_id, v_contract.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function crm.approve_contract(uuid, uuid) to authenticated;

create or replace function crm.send_contract(
  p_contract_id    uuid,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_contract crm.contracts%rowtype;
  v_contract_number text;
  v_actor uuid;
begin
  if not core.current_role_has_permission('crm.contract.send') then
    raise exception 'Missing permission: crm.contract.send';
  end if;

  v_actor := core.current_user_id();

  select * into v_contract from crm.contracts where id = p_contract_id for update;

  if not found then
    raise exception 'Contract % not found, or not visible to you.', p_contract_id;
  end if;

  if v_contract.status <> 'approved' then
    raise exception 'Contract % cannot be sent from its current status "%".', p_contract_id, v_contract.status;
  end if;

  v_contract_number := 'CT-' || to_char(now(), 'YYYY') || '-' || lpad((floor(random() * 999999))::text, 6, '0');

  update crm.contracts
  set status = 'sent',
      contract_number = coalesce(contract_number, v_contract_number),
      updated_at = now(), updated_by = v_actor
  where id = p_contract_id;

  if not found then
    raise exception 'Not permitted to send Contract %, or it no longer exists.', p_contract_id;
  end if;

  perform core.publish_domain_event(
    p_contract_id, 'contract', 'ContractSent',
    jsonb_build_object('contract_id', p_contract_id, 'opportunity_id', v_contract.opportunity_id),
    'crm', v_contract.company_id, v_contract.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function crm.send_contract(uuid, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- crm.activate_contract() -- signed -> active.
-- ----------------------------------------------------------------------------
create or replace function crm.activate_contract(
  p_contract_id    uuid,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_contract crm.contracts%rowtype;
  v_actor uuid;
begin
  if not core.current_role_has_permission('crm.contract.activate') then
    raise exception 'Missing permission: crm.contract.activate';
  end if;

  v_actor := core.current_user_id();

  select * into v_contract from crm.contracts where id = p_contract_id for update;

  if not found then
    raise exception 'Contract % not found, or not visible to you.', p_contract_id;
  end if;

  if v_contract.status <> 'signed' then
    raise exception 'Contract % cannot be activated from its current status "%": only signed may transition.', p_contract_id, v_contract.status;
  end if;

  update crm.contracts
  set status = 'active', updated_at = now(), updated_by = v_actor
  where id = p_contract_id;

  if not found then
    raise exception 'Not permitted to activate Contract %, or it no longer exists.', p_contract_id;
  end if;

  perform core.publish_domain_event(
    p_contract_id, 'contract', 'ContractActivated',
    jsonb_build_object('contract_id', p_contract_id, 'opportunity_id', v_contract.opportunity_id),
    'crm', v_contract.company_id, v_contract.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function crm.activate_contract(uuid, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- crm.complete_contract() -- active -> completed.
-- ----------------------------------------------------------------------------
create or replace function crm.complete_contract(
  p_contract_id    uuid,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_contract crm.contracts%rowtype;
  v_actor uuid;
begin
  if not core.current_role_has_permission('crm.contract.complete') then
    raise exception 'Missing permission: crm.contract.complete';
  end if;

  v_actor := core.current_user_id();

  select * into v_contract from crm.contracts where id = p_contract_id for update;

  if not found then
    raise exception 'Contract % not found, or not visible to you.', p_contract_id;
  end if;

  if v_contract.status <> 'active' then
    raise exception 'Contract % cannot be completed from its current status "%": only active may transition.', p_contract_id, v_contract.status;
  end if;

  update crm.contracts
  set status = 'completed', updated_at = now(), updated_by = v_actor
  where id = p_contract_id;

  if not found then
    raise exception 'Not permitted to complete Contract %, or it no longer exists.', p_contract_id;
  end if;

  perform core.publish_domain_event(
    p_contract_id, 'contract', 'ContractCompleted',
    jsonb_build_object('contract_id', p_contract_id, 'opportunity_id', v_contract.opportunity_id),
    'crm', v_contract.company_id, v_contract.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function crm.complete_contract(uuid, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- crm.cancel_contract() -- from any non-terminal status, requires a reason.
-- ----------------------------------------------------------------------------
create or replace function crm.cancel_contract(
  p_contract_id    uuid,
  p_reason         text,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_contract crm.contracts%rowtype;
  v_actor uuid;
begin
  if not core.current_role_has_permission('crm.contract.cancel') then
    raise exception 'Missing permission: crm.contract.cancel';
  end if;

  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'A reason is required to cancel a Contract.';
  end if;

  v_actor := core.current_user_id();

  select * into v_contract from crm.contracts where id = p_contract_id for update;

  if not found then
    raise exception 'Contract % not found, or not visible to you.', p_contract_id;
  end if;

  if v_contract.status in ('completed', 'cancelled', 'terminated') then
    raise exception 'Contract % is already % and cannot be cancelled.', p_contract_id, v_contract.status;
  end if;

  update crm.contracts
  set status = 'cancelled', updated_at = now(), updated_by = v_actor
  where id = p_contract_id;

  if not found then
    raise exception 'Not permitted to cancel Contract %, or it no longer exists.', p_contract_id;
  end if;

  perform core.publish_domain_event(
    p_contract_id, 'contract', 'ContractCancelled',
    jsonb_build_object('contract_id', p_contract_id, 'opportunity_id', v_contract.opportunity_id, 'reason', p_reason),
    'crm', v_contract.company_id, v_contract.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function crm.cancel_contract(uuid, text, uuid) to authenticated;
