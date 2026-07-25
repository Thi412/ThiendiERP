-- ============================================================================
-- Migration 052: wire the Document Checklist Engine into Education —
-- SRS-026's second real module consumer, proving the engine is genuinely
-- reusable across modules rather than accidentally Immigration-specific.
--
-- Mirrors migration 048's addition to Immigration EXACTLY: same new
-- p_assigned_to parameter (sourced from the ContractSigned payload,
-- migration 022 — never a direct query into crm.opportunities), same
-- single `perform documents.create_checklist_instance(...)` call, same
-- placement (after the owning record is created, before marking the event
-- processed). owner_type is 'education_enrollment', owner_id is the
-- Student's own id (this codebase models one Student per signed Contract,
-- with zero or more course Enrollment rows under it — the checklist
-- belongs to the student's overall enrollment process, not to an
-- individual course).
--
-- Criteria passed is `{}`, same honest limitation as Immigration's: this
-- schema doesn't yet capture a destination country/program type to match
-- against (SRS-017/018's fuller scope, still future work) — only a
-- company's configured fallback/default `education` template will ever
-- match here until that richer data exists. Nothing about
-- documents.create_checklist_instance() itself needed to change to
-- support this — the exact same generic function Immigration already
-- calls.
-- ============================================================================

drop function if exists education.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, jsonb, text, text, text);

create or replace function education.handle_contract_signed(
  p_event_id       uuid,
  p_contract_id    uuid,
  p_opportunity_id uuid,
  p_company_id     uuid,
  p_branch_id      uuid,
  p_line_items     jsonb,
  p_customer_name  text,
  p_customer_email text,
  p_customer_phone text,
  p_assigned_to    uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = education, documents, core, public
as $$
declare
  v_subscriber_name text := 'education.contract_signed_student_creator';
  v_student_id       uuid;
  v_student_code     text;
  v_item              jsonb;
  v_has_education     boolean := false;
begin
  if exists (
    select 1 from education.processed_events
    where event_id = p_event_id and subscriber_name = v_subscriber_name
  ) then
    return null;
  end if;

  for v_item in select * from jsonb_array_elements(p_line_items)
  loop
    if v_item->>'product_type' = 'education' then
      v_has_education := true;
      exit;
    end if;
  end loop;

  if not v_has_education then
    insert into education.processed_events (event_id, subscriber_name) values (p_event_id, v_subscriber_name);
    return null;
  end if;

  select id into v_student_id from education.students where contract_id = p_contract_id;

  if v_student_id is not null then
    insert into education.processed_events (event_id, subscriber_name) values (p_event_id, v_subscriber_name)
    on conflict do nothing;
    return v_student_id;
  end if;

  v_student_code := 'STU-' || to_char(now(), 'YYYY') || '-' || lpad((floor(random() * 999999))::text, 6, '0');

  insert into education.students (
    company_id, branch_id, contract_id, opportunity_id, student_code, full_name, email, phone, status
  ) values (
    p_company_id, p_branch_id, p_contract_id, p_opportunity_id, v_student_code,
    coalesce(p_customer_name, 'Unknown'), p_customer_email, p_customer_phone, 'enrolled'
  )
  returning id into v_student_id;

  for v_item in select * from jsonb_array_elements(p_line_items)
  loop
    if v_item->>'product_type' = 'education' then
      insert into education.enrollments (student_id, course_name, status)
      values (v_student_id, v_item->>'product_name', 'enrolled');
    end if;
  end loop;

  -- SRS-026's auto-generation requirement — the exact same generic
  -- function Immigration calls (migration 048), unmodified.
  perform documents.create_checklist_instance(
    'education', 'education_enrollment', v_student_id, p_company_id, p_branch_id, '{}'::jsonb,
    p_assigned_to
  );

  insert into education.processed_events (event_id, subscriber_name) values (p_event_id, v_subscriber_name);

  return v_student_id;
end;
$$;

revoke all on function education.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, jsonb, text, text, text, uuid) from public;
grant execute on function education.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, jsonb, text, text, text, uuid) to service_role;
