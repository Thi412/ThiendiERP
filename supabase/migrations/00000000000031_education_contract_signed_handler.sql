-- ============================================================================
-- Migration 031: education.handle_contract_signed() — the second real
-- cross-module ContractSigned subscriber.
-- Refs: SRS-017 §2a (amended), PROJECT_DOCUMENTATION.md §7.3, §7.4, §8.1.
--
-- SECURITY DEFINER, EXECUTE granted ONLY to service_role — identical
-- reasoning as finance.handle_contract_signed() (migration 026): this
-- creates a business record purely from an event payload, which is only
-- safe because the sole caller is the trusted Event Bus dispatcher.
--
-- The one behavior finance.handle_contract_signed() did NOT need: this
-- function must inspect the payload's line_items and NO-OP entirely if
-- none are education products (SRS-017 §2a: "if none are education
-- products, no-op — this contract is immigration-only or another product
-- line entirely"). Immigration's handler (a future round) will apply the
-- identical filter for 'immigration' instead.
-- ============================================================================

create or replace function education.handle_contract_signed(
  p_event_id       uuid,
  p_contract_id    uuid,
  p_opportunity_id uuid,
  p_company_id     uuid,
  p_branch_id      uuid,
  p_line_items     jsonb,
  p_customer_name  text,
  p_customer_email text,
  p_customer_phone text
)
returns uuid  -- the new student_id, or NULL if no-op (not an education contract, or already processed)
language plpgsql
security definer
set search_path = education, core, public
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

  -- The filter SRS-017 §2a requires: only act if at least one line item is
  -- an education product. A contract that's immigration-only (or "other"
  -- only) is correctly none of this module's business.
  for v_item in select * from jsonb_array_elements(p_line_items)
  loop
    if v_item->>'product_type' = 'education' then
      v_has_education := true;
      exit;
    end if;
  end loop;

  if not v_has_education then
    -- Still record that we looked at this event, so a later replay
    -- doesn't re-scan the same non-education contract repeatedly — this
    -- IS "processing" the event, just concluding no action was needed.
    insert into education.processed_events (event_id, subscriber_name) values (p_event_id, v_subscriber_name);
    return null;
  end if;

  -- Defensive second check (same reasoning as finance.handle_contract_signed()):
  -- rely on the table's own unique(contract_id) constraint as ground truth,
  -- not just the processed_events check, in case of a differently-keyed replay.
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

  -- One Enrollment per education line item (SRS-017 §2a).
  for v_item in select * from jsonb_array_elements(p_line_items)
  loop
    if v_item->>'product_type' = 'education' then
      insert into education.enrollments (student_id, course_name, status)
      values (v_student_id, v_item->>'product_name', 'enrolled');
    end if;
  end loop;

  insert into education.processed_events (event_id, subscriber_name) values (p_event_id, v_subscriber_name);

  return v_student_id;
end;
$$;

revoke all on function education.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, jsonb, text, text, text) from public;
grant execute on function education.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, jsonb, text, text, text) to service_role;
