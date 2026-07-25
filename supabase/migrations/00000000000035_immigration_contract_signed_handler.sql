-- ============================================================================
-- Migration 035: immigration.handle_contract_signed() — the third real
-- cross-module ContractSigned subscriber.
-- Refs: SRS-020 §3.1 (Event Subscription Contract), PROJECT_DOCUMENTATION.md
-- §7.3, §7.4, §8.1.
--
-- Identical shape to education.handle_contract_signed() (migration 031):
-- SECURITY DEFINER, service_role-only, filters the payload's line_items
-- and no-ops if none match this module's product_type. The two functions
-- are intentionally near-duplicates of each other rather than sharing one
-- generic "create record if line item type X" function — each module owns
-- its own handler in its own schema, so Immigration's logic can diverge
-- (case_number format, applicant fields, whatever SRS-020 needs next)
-- without ever touching Education's function or vice versa.
-- ============================================================================

create or replace function immigration.handle_contract_signed(
  p_event_id        uuid,
  p_contract_id     uuid,
  p_opportunity_id  uuid,
  p_company_id      uuid,
  p_branch_id       uuid,
  p_line_items      jsonb,
  p_customer_name   text,
  p_customer_email  text,
  p_customer_phone  text
)
returns uuid  -- the new case_id, or NULL if no-op (not an immigration contract, or already processed)
language plpgsql
security definer
set search_path = immigration, core, public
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

  -- SRS-020 §3.1's filter: only act if at least one line item is an
  -- immigration product. A contract that's education-only (or "other"
  -- only) is correctly none of this module's business.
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

  insert into immigration.processed_events (event_id, subscriber_name) values (p_event_id, v_subscriber_name);

  return v_case_id;
end;
$$;

revoke all on function immigration.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, jsonb, text, text, text) from public;
grant execute on function immigration.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, jsonb, text, text, text) to service_role;
