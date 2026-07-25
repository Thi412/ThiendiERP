-- ============================================================================
-- Migration 065: Quotation Management (CRM Core continuation, Milestone 6).
--
-- Closes the previously-identified gap: pending_approval/approved exist in
-- crm.quotations' status CHECK constraint but no function ever transitioned
-- through them (every Quotation went draft -> sent directly). Adds the
-- approval workflow, mirroring crm.submit_contract_for_approval()/
-- crm.approve_contract()'s exact shape.
--
-- Also fixes a real bug found while rewriting these functions:
-- crm.accept_quotation() had NO explicit permission check at all (unlike
-- its siblings send_quotation()/reject_quotation(), which both correctly
-- check their own permission) -- the same class of gap found and fixed
-- multiple times earlier in this codebase (Contract functions, Lead/
-- Opportunity transitions). Fixed here as part of this same migration,
-- not treated as a stop condition -- RLS still scoped it by company/
-- branch/ownership throughout, and the fix follows this codebase's own
-- well-established pattern.
--
-- Every transition function below also gains, consistent with every other
-- transition function added since Milestone 2: FOR UPDATE row locking,
-- branch-aware event publishing via core.publish_domain_event()
-- (aggregate_type='quotation'), and correlation_id/actor_id threading.
-- ============================================================================

insert into core.permissions (code, module, action, description) values
  ('crm.quotation.approve', 'crm', 'approve', 'Approve a Quotation pending approval');

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  p.code = 'crm.quotation.approve'
  and r.name in ('sales_manager', 'branch_manager', 'ceo', 'super_admin');

-- ----------------------------------------------------------------------------
-- crm.submit_quotation_for_approval()
-- ----------------------------------------------------------------------------
create or replace function crm.submit_quotation_for_approval(
  p_quotation_id   uuid,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_quotation crm.quotations%rowtype;
  v_actor uuid;
begin
  if not core.current_role_has_permission('crm.quotation.create') then
    raise exception 'Missing permission: crm.quotation.create';
  end if;

  v_actor := core.current_user_id();

  select * into v_quotation from crm.quotations where id = p_quotation_id for update;

  if not found then
    raise exception 'Quotation % not found, or not visible to you.', p_quotation_id;
  end if;

  if v_quotation.status <> 'draft' then
    raise exception 'Quotation % cannot be submitted for approval from status "%": only draft may transition.',
      p_quotation_id, v_quotation.status;
  end if;

  update crm.quotations
  set status = 'pending_approval', updated_at = now(), updated_by = v_actor
  where id = p_quotation_id;

  if not found then
    raise exception 'Not permitted to submit Quotation %, or it no longer exists.', p_quotation_id;
  end if;

  perform core.publish_domain_event(
    p_quotation_id, 'quotation', 'QuotationSubmittedForApproval',
    jsonb_build_object('quotation_id', p_quotation_id, 'opportunity_id', v_quotation.opportunity_id),
    'crm', v_quotation.company_id, v_quotation.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function crm.submit_quotation_for_approval(uuid, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- crm.approve_quotation()
-- ----------------------------------------------------------------------------
create or replace function crm.approve_quotation(
  p_quotation_id   uuid,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_quotation crm.quotations%rowtype;
  v_actor uuid;
begin
  if not core.current_role_has_permission('crm.quotation.approve') then
    raise exception 'Missing permission: crm.quotation.approve';
  end if;

  v_actor := core.current_user_id();

  select * into v_quotation from crm.quotations where id = p_quotation_id for update;

  if not found then
    raise exception 'Quotation % not found, or not visible to you.', p_quotation_id;
  end if;

  if v_quotation.status <> 'pending_approval' then
    raise exception 'Quotation % cannot be approved from status "%": only pending_approval may transition.',
      p_quotation_id, v_quotation.status;
  end if;

  update crm.quotations
  set status = 'approved', updated_at = now(), updated_by = v_actor
  where id = p_quotation_id;

  if not found then
    raise exception 'Not permitted to approve Quotation %, or it no longer exists.', p_quotation_id;
  end if;

  perform core.publish_domain_event(
    p_quotation_id, 'quotation', 'QuotationApproved',
    jsonb_build_object('quotation_id', p_quotation_id, 'opportunity_id', v_quotation.opportunity_id),
    'crm', v_quotation.company_id, v_quotation.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function crm.approve_quotation(uuid, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- crm.send_quotation() -- FOR UPDATE + event added; permission check
-- already existed, unchanged. Precondition extended to allow sending from
-- 'approved' (already true before this migration) as well as 'draft'.
-- ----------------------------------------------------------------------------
create or replace function crm.send_quotation(
  p_quotation_id   uuid,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_quotation crm.quotations%rowtype;
  v_actor uuid;
begin
  if not core.current_role_has_permission('crm.quotation.send') then
    raise exception 'Missing permission: crm.quotation.send';
  end if;

  v_actor := core.current_user_id();

  select * into v_quotation from crm.quotations where id = p_quotation_id for update;

  if not found then
    raise exception 'Quotation % not found, or not visible to you.', p_quotation_id;
  end if;

  if v_quotation.status not in ('draft', 'approved') then
    raise exception 'Quotation % cannot be sent from its current status "%".', p_quotation_id, v_quotation.status;
  end if;

  update crm.quotations
  set status = 'sent', updated_at = now(), updated_by = v_actor
  where id = p_quotation_id;

  if not found then
    raise exception 'Not permitted to send Quotation %, or it no longer exists.', p_quotation_id;
  end if;

  perform core.publish_domain_event(
    p_quotation_id, 'quotation', 'QuotationSent',
    jsonb_build_object('quotation_id', p_quotation_id, 'opportunity_id', v_quotation.opportunity_id),
    'crm', v_quotation.company_id, v_quotation.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function crm.send_quotation(uuid, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- crm.accept_quotation() -- SECURITY FIX: adds the explicit permission
-- check this function was always missing, plus FOR UPDATE + event.
-- ----------------------------------------------------------------------------
create or replace function crm.accept_quotation(
  p_quotation_id   uuid,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_quotation crm.quotations%rowtype;
  v_actor uuid;
begin
  if not core.current_role_has_permission('crm.quotation.accept') then
    raise exception 'Missing permission: crm.quotation.accept';
  end if;

  v_actor := core.current_user_id();

  select * into v_quotation from crm.quotations where id = p_quotation_id for update;

  if not found then
    raise exception 'Quotation % not found, or not visible to the current user.', p_quotation_id;
  end if;

  if v_quotation.status not in ('sent', 'viewed') then
    raise exception
      'Quotation % cannot be accepted from status "%": only sent/viewed may transition to accepted.',
      p_quotation_id, v_quotation.status;
  end if;

  update crm.quotations
  set status = 'accepted', updated_at = now(), updated_by = v_actor
  where id = p_quotation_id;

  if not found then
    raise exception 'Not permitted to accept Quotation %, or it no longer exists.', p_quotation_id;
  end if;

  perform core.publish_domain_event(
    p_quotation_id, 'quotation', 'QuotationAccepted',
    jsonb_build_object('quotation_id', p_quotation_id, 'opportunity_id', v_quotation.opportunity_id),
    'crm', v_quotation.company_id, v_quotation.branch_id, p_correlation_id, v_actor
  );

  -- TODO (still applies -- Contract round already resolved this for Won,
  -- but Quotation acceptance's own draft-Contract upsert was handled
  -- inside crm.mark_opportunity_won(), not here -- unchanged this round).
end;
$$;

grant execute on function crm.accept_quotation(uuid, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- crm.reject_quotation() -- FOR UPDATE + event added; permission check
-- already existed, unchanged.
-- ----------------------------------------------------------------------------
create or replace function crm.reject_quotation(
  p_quotation_id   uuid,
  p_reason         text,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_quotation crm.quotations%rowtype;
  v_actor uuid;
begin
  if not core.current_role_has_permission('crm.quotation.reject') then
    raise exception 'Missing permission: crm.quotation.reject';
  end if;

  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'A reason is required to reject a Quotation.';
  end if;

  v_actor := core.current_user_id();

  select * into v_quotation from crm.quotations where id = p_quotation_id for update;

  if not found then
    raise exception 'Quotation % not found, or not visible to you.', p_quotation_id;
  end if;

  if v_quotation.status not in ('sent', 'viewed') then
    raise exception 'Quotation % cannot be rejected from its current status "%".', p_quotation_id, v_quotation.status;
  end if;

  update crm.quotations
  set status = 'rejected', rejected_reason = p_reason, updated_at = now(), updated_by = v_actor
  where id = p_quotation_id;

  if not found then
    raise exception 'Not permitted to reject Quotation %, or it no longer exists.', p_quotation_id;
  end if;

  perform core.publish_domain_event(
    p_quotation_id, 'quotation', 'QuotationRejected',
    jsonb_build_object('quotation_id', p_quotation_id, 'opportunity_id', v_quotation.opportunity_id, 'reason', p_reason),
    'crm', v_quotation.company_id, v_quotation.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function crm.reject_quotation(uuid, text, uuid) to authenticated;
