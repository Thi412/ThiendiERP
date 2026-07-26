-- ============================================================================
-- Migration 071: Immigration Case Management (CRM Core continuation,
-- Milestone 9). Mirrors Milestone 8's Student Management shape exactly:
--   1. immigration.handle_contract_signed() now publishes
--      ImmigrationCaseOpened -- same gap as Education's own handler had
--      (no domain event on record creation), same fix.
--   2. immigration.update_case_status() -- the first real Case mutation.
--      immigration.cases has 13 possible statuses (case_opened through
--      withdrawn) forming a real visa-processing pipeline, but the exact
--      legal transition graph between them (e.g. can embassy_review go
--      directly to on_hold? can visa_rejected loop back to
--      document_collection for a reappeal?) is real business-process
--      knowledge this migration does not have and should not invent.
--      Rather than guess a strict linear state machine (which would be
--      fabricating a business rule), this function follows the same
--      "generic stage move" pattern already proven safe for
--      crm.update_opportunity_stage() -- any non-terminal status may move
--      to any other non-terminal status, FOR UPDATE-locked, permission-
--      gated, with a required reason specifically for the
--      reason-worthy destinations (on_hold, cancelled, withdrawn,
--      visa_rejected). Terminal statuses (completed, cancelled,
--      withdrawn) cannot be moved out of. This is a deliberately
--      conservative generalization, not a guess at the real pipeline's
--      exact rules -- if a stricter sequence is required, that is a
--      business-rule decision for a human to specify.
-- ============================================================================

drop function if exists immigration.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, jsonb, text, text, text, uuid);

create or replace function immigration.handle_contract_signed(
  p_event_id        uuid,
  p_contract_id     uuid,
  p_opportunity_id  uuid,
  p_company_id      uuid,
  p_branch_id       uuid,
  p_line_items      jsonb,
  p_customer_name   text,
  p_customer_email  text,
  p_customer_phone  text,
  p_assigned_to     uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = immigration, documents, core, public
as $$
declare
  v_subscriber_name  text := 'immigration.contract_signed_case_creator';
  v_case_id          uuid;
  v_case_number      text;
  v_item             jsonb;
  v_has_immigration  boolean := false;
begin
  if exists (
    select 1 from immigration.processed_events
    where event_id = p_event_id and subscriber_name = v_subscriber_name
  ) then
    return null;
  end if;

  for v_item in select * from jsonb_array_elements(p_line_items)
  loop
    if v_item->>'product_type' = 'immigration' then
      v_has_immigration := true;
      exit;
    end if;
  end loop;

  if not v_has_immigration then
    insert into immigration.processed_events (event_id, subscriber_name) values (p_event_id, v_subscriber_name);
    return null;
  end if;

  select id into v_case_id from immigration.cases where contract_id = p_contract_id;

  if v_case_id is not null then
    insert into immigration.processed_events (event_id, subscriber_name) values (p_event_id, v_subscriber_name)
    on conflict do nothing;
    return v_case_id;
  end if;

  v_case_number := 'IM-' || to_char(now(), 'YYYY') || '-' || lpad((floor(random() * 999999))::text, 6, '0');

  insert into immigration.cases (
    company_id, branch_id, contract_id, opportunity_id, case_number,
    applicant_name, applicant_email, applicant_phone, status
  ) values (
    p_company_id, p_branch_id, p_contract_id, p_opportunity_id, v_case_number,
    coalesce(p_customer_name, 'Unknown'), p_customer_email, p_customer_phone, 'case_opened'
  )
  returning id into v_case_id;

  perform documents.create_checklist_instance(
    'immigration', 'immigration_case', v_case_id, p_company_id, p_branch_id, '{}'::jsonb,
    p_assigned_to
  );

  -- NEW: ImmigrationCaseOpened -- the Case's own creation event, feeding
  -- the Timeline Engine (same fix Milestone 8 applied to Education).
  perform core.publish_domain_event(
    v_case_id, 'immigration_case', 'ImmigrationCaseOpened',
    jsonb_build_object(
      'case_id', v_case_id, 'contract_id', p_contract_id, 'opportunity_id', p_opportunity_id,
      'case_number', v_case_number
    ),
    'immigration', p_company_id, p_branch_id, null, p_assigned_to
  );

  insert into immigration.processed_events (event_id, subscriber_name) values (p_event_id, v_subscriber_name);

  return v_case_id;
end;
$$;

revoke all on function immigration.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, jsonb, text, text, text, uuid) from public;
grant execute on function immigration.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, jsonb, text, text, text, uuid) to service_role;

-- ----------------------------------------------------------------------------
-- immigration.case.manage_status permission + immigration.update_case_status()
-- ----------------------------------------------------------------------------
insert into core.permissions (code, module, action, description) values
  ('immigration.case.manage_status', 'immigration', 'update', 'Change an Immigration Case''s processing status');

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  p.code = 'immigration.case.manage_status'
  and r.name in ('visa_manager', 'branch_manager', 'ceo', 'super_admin');

create policy cases_update on immigration.cases
  for update
  to authenticated
  using (
    core.current_role_has_permission('immigration.case.manage_status')
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
  )
  with check (company_id = core.current_company_id());

create or replace function immigration.update_case_status(
  p_case_id        uuid,
  p_new_status     text,
  p_reason         text default null,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = immigration, core, public
as $$
declare
  v_case immigration.cases%rowtype;
  v_actor uuid;
  v_reason_required_statuses text[] := array['on_hold', 'cancelled', 'withdrawn', 'visa_rejected'];
  v_terminal_statuses text[] := array['completed', 'cancelled', 'withdrawn'];
begin
  if not core.current_role_has_permission('immigration.case.manage_status') then
    raise exception 'Missing permission: immigration.case.manage_status';
  end if;

  if p_new_status not in (
    'case_opened', 'document_collection', 'application_submitted', 'medical', 'biometric',
    'embassy_review', 'visa_approved', 'visa_rejected', 'departure_arranged', 'completed',
    'on_hold', 'cancelled', 'withdrawn'
  ) then
    raise exception 'Invalid target status "%".', p_new_status;
  end if;

  if p_new_status = any(v_reason_required_statuses) and (p_reason is null or length(trim(p_reason)) = 0) then
    raise exception 'A reason is required to move this Case to "%".', p_new_status;
  end if;

  v_actor := core.current_user_id();

  select * into v_case from immigration.cases where id = p_case_id for update;

  if not found then
    raise exception 'Case % not found, or not visible to you.', p_case_id;
  end if;

  if v_case.status = any(v_terminal_statuses) then
    raise exception 'Case % is already % and cannot change status further.', p_case_id, v_case.status;
  end if;

  if v_case.status = p_new_status then
    raise exception 'Case % is already in status "%".', p_case_id, p_new_status;
  end if;

  update immigration.cases
  set status = p_new_status, updated_at = now(), updated_by = v_actor
  where id = p_case_id;

  if not found then
    raise exception 'Not permitted to update Case %, or it no longer exists.', p_case_id;
  end if;

  perform core.publish_domain_event(
    p_case_id, 'immigration_case', 'ImmigrationCaseStatusChanged',
    jsonb_build_object(
      'case_id', p_case_id, 'previous_status', v_case.status, 'new_status', p_new_status, 'reason', p_reason
    ),
    'immigration', v_case.company_id, v_case.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function immigration.update_case_status(uuid, text, text, uuid) to authenticated;
