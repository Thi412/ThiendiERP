-- ============================================================================
-- Migration 048: wire the Document Checklist Engine into Immigration —
-- SRS-026's first real module consumer, SRS-020's own "document checklist
-- is future work" note now fulfilled.
--
-- immigration.cases does not yet capture a destination country/program
-- type (SRS-020's fuller scope, still future work), so the criteria
-- passed here is `{}` — matching only a company's configured fallback/
-- default template (documents.create_checklist_instance()'s own
-- documented behavior, proven in this round's verification: no matching
-- template correctly creates no checklist instance at all, never a
-- fabricated one). Once a destination country is captured, richer
-- criteria can be passed here without any change to the Document
-- Checklist Engine itself — only this one call site.
-- ============================================================================

-- CREATE OR REPLACE only replaces a function with the EXACT SAME
-- signature — adding p_assigned_to below creates a new overload rather
-- than replacing the prior 9-parameter version, unless that version is
-- dropped explicitly first.
drop function if exists immigration.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, jsonb, text, text, text);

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

  -- SRS-026's auto-generation requirement. No-ops cleanly if the company
  -- hasn't configured a matching (or fallback) template yet — see this
  -- migration's header comment. p_assigned_to comes from the
  -- ContractSigned event payload itself (migration 022's amendment) —
  -- never a direct query into crm.opportunities, preserving the module
  -- boundary (PROJECT_DOCUMENTATION.md §6) exactly like every other field
  -- this handler already reads only from its event payload.
  perform documents.create_checklist_instance(
    'immigration', 'immigration_case', v_case_id, p_company_id, p_branch_id, '{}'::jsonb,
    p_assigned_to
  );

  insert into immigration.processed_events (event_id, subscriber_name) values (p_event_id, v_subscriber_name);

  return v_case_id;
end;
$$;

revoke all on function immigration.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, jsonb, text, text, text, uuid) from public;
grant execute on function immigration.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, jsonb, text, text, text, uuid) to service_role;
