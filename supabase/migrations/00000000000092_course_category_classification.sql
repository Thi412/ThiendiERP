-- ============================================================================
-- Migration 092: Course category classification (Documents Hub follow-up
-- -- "Cách B" decision: Checklist Templates should be able to auto-select
-- based on whether a Contract is for a study-abroad program or a language
-- center course (e.g. Chinese language), rather than every Student always
-- receiving the same default Checklist Template regardless of program type.
--
-- Root cause found by reading the actual data flow before touching
-- anything: education.handle_contract_signed() (migration 070) always
-- passes criteria = '{}'::jsonb to documents.create_checklist_instance(),
-- so only a Template whose own criteria is ALSO '{}' can ever match
-- (criteria <@ p_criteria requires the template's criteria to be a
-- subset of what's passed in). A new Template with real criteria would
-- silently never be selected without this fix.
--
-- Full chain touched, in order, each additive (no signature changes,
-- only new nullable column + extra field threaded through existing
-- jsonb_build_object/jsonb_agg calls already in each function):
--   crm.quotation_items          (+ course_category column)
--   crm.create_quotation_draft() (reads course_category from client JSON)
--   crm.mark_opportunity_won()   (copies it into the Contract-bound JSONB)
--   crm.contract_items           (+ course_category column)
--   crm.upsert_draft_contract()  (copies it into contract_items)
--   crm.mark_contract_signed()   (includes it in the ContractSigned payload)
--   education.handle_contract_signed() (builds real criteria from it)
-- ============================================================================

alter table crm.quotation_items add column course_category text
  check (course_category is null or course_category in ('study_abroad', 'language_center'));
alter table crm.contract_items add column course_category text
  check (course_category is null or course_category in ('study_abroad', 'language_center'));

comment on column crm.quotation_items.course_category is
  'Which education sub-program this line item is for (study_abroad vs '
  'language_center, e.g. Chinese language courses) -- NULL for '
  'non-education line items, or education items not yet classified. '
  'Threaded through to Contract -> ContractSigned -> Checklist Template '
  'auto-selection (migration 092).';

-- ----------------------------------------------------------------------------
-- crm.create_quotation_draft() -- same signature, now also reads
-- course_category from each client-provided item.
-- ----------------------------------------------------------------------------
create or replace function crm.create_quotation_draft(
  p_opportunity_id     uuid,
  p_items              jsonb,
  p_valid_until        date default null,
  p_discount_percent   numeric default 0
)
returns uuid
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_opportunity     crm.opportunities%rowtype;
  v_quotation_id    uuid;
  v_next_version    int;
  v_item            jsonb;
  v_subtotal        numeric(14, 2) := 0;
  v_line_total      numeric(14, 2);
  v_discount_amount numeric(14, 2);
  v_total_amount    numeric(14, 2);
begin
  select * into v_opportunity from crm.opportunities where id = p_opportunity_id;

  if not found then
    raise exception 'Opportunity % not found, or not visible to the current user.', p_opportunity_id;
  end if;

  if jsonb_array_length(p_items) = 0 then
    raise exception 'A Quotation must have at least one line item.';
  end if;

  select coalesce(max(version), 0) + 1 into v_next_version
  from crm.quotations where opportunity_id = p_opportunity_id;

  insert into crm.quotations (
    company_id, branch_id, opportunity_id, version, status,
    discount_percent, valid_until, assigned_to, created_by
  ) values (
    v_opportunity.company_id, v_opportunity.branch_id, p_opportunity_id, v_next_version, 'draft',
    coalesce(p_discount_percent, 0), p_valid_until, v_opportunity.assigned_to, core.current_user_id()
  )
  returning id into v_quotation_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_line_total := (v_item->>'quantity')::numeric * (v_item->>'unit_price')::numeric;
    v_subtotal := v_subtotal + v_line_total;

    insert into crm.quotation_items (
      quotation_id, product_name, description, quantity, unit_price, line_total, product_type,
      course_category, sort_order
    ) values (
      v_quotation_id,
      v_item->>'product_name',
      v_item->>'description',
      (v_item->>'quantity')::numeric,
      (v_item->>'unit_price')::numeric,
      v_line_total,
      coalesce(v_item->>'product_type', 'other'),
      v_item->>'course_category',
      coalesce((v_item->>'sort_order')::int, 0)
    );
  end loop;

  v_discount_amount := round(v_subtotal * coalesce(p_discount_percent, 0) / 100, 2);
  v_total_amount := v_subtotal - v_discount_amount;

  update crm.quotations
  set subtotal = v_subtotal, discount_amount = v_discount_amount, total_amount = v_total_amount
  where id = v_quotation_id;

  return v_quotation_id;
end;
$$;

grant execute on function crm.create_quotation_draft(uuid, jsonb, date, numeric) to authenticated;

-- ----------------------------------------------------------------------------
-- crm.mark_opportunity_won() -- same signature, its own jsonb_agg now
-- also carries course_category through to upsert_draft_contract().
-- ----------------------------------------------------------------------------
create or replace function crm.mark_opportunity_won(
  p_opportunity_id uuid,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_opportunity crm.opportunities%rowtype;
  v_actor uuid;
  v_quotation_id uuid;
  v_items jsonb;
begin
  if not core.current_role_has_permission('crm.opportunity.update') then
    raise exception 'Missing permission: crm.opportunity.update';
  end if;

  v_actor := core.current_user_id();

  select * into v_opportunity from crm.opportunities where id = p_opportunity_id for update;

  if not found then
    raise exception 'Opportunity % not found, or not visible to the current user.', p_opportunity_id;
  end if;

  if v_opportunity.status not in ('open', 'proposal', 'negotiation') then
    raise exception 'Opportunity % cannot be marked Won from status "%".', p_opportunity_id, v_opportunity.status;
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
      'product_type', qi.product_type, 'course_category', qi.course_category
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
-- crm.upsert_draft_contract() -- same signature, copies course_category
-- into contract_items.
-- ----------------------------------------------------------------------------
create or replace function crm.upsert_draft_contract(
  p_opportunity_id uuid,
  p_items          jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_opportunity   crm.opportunities%rowtype;
  v_contract      crm.contracts%rowtype;
  v_contract_id   uuid;
  v_item          jsonb;
  v_line_total    numeric(14, 2);
  v_total         numeric(14, 2) := 0;
begin
  select * into v_opportunity from crm.opportunities where id = p_opportunity_id;

  if not found then
    raise exception 'Opportunity % not found, or not visible to the current user.', p_opportunity_id;
  end if;

  select * into v_contract from crm.contracts where opportunity_id = p_opportunity_id;

  if not found then
    insert into crm.contracts (company_id, branch_id, opportunity_id, status, assigned_to, created_by)
    values (v_opportunity.company_id, v_opportunity.branch_id, p_opportunity_id, 'draft', v_opportunity.assigned_to, core.current_user_id())
    returning id into v_contract_id;
  elsif v_contract.status = 'draft' then
    v_contract_id := v_contract.id;
  else
    return v_contract.id;
  end if;

  delete from crm.contract_items where contract_id = v_contract_id;

  if p_items is not null then
    for v_item in select * from jsonb_array_elements(p_items)
    loop
      v_line_total := (v_item->>'quantity')::numeric * (v_item->>'unit_price')::numeric;
      v_total := v_total + v_line_total;

      insert into crm.contract_items (
        contract_id, product_name, description, quantity, unit_price, line_total, product_type,
        course_category, sort_order
      ) values (
        v_contract_id,
        v_item->>'product_name',
        v_item->>'description',
        (v_item->>'quantity')::numeric,
        (v_item->>'unit_price')::numeric,
        v_line_total,
        coalesce(v_item->>'product_type', 'other'),
        v_item->>'course_category',
        coalesce((v_item->>'sort_order')::int, 0)
      );
    end loop;
  end if;

  update crm.contracts set total_value = v_total, updated_at = now() where id = v_contract_id;

  return v_contract_id;
end;
$$;

grant execute on function crm.upsert_draft_contract(uuid, jsonb) to authenticated;

-- ----------------------------------------------------------------------------
-- crm.mark_contract_signed() -- same signature, ContractSigned payload's
-- line_items now also carries course_category per item.
-- ----------------------------------------------------------------------------
create or replace function crm.mark_contract_signed(
  p_contract_id     uuid,
  p_signed_by_name  text,
  p_correlation_id  uuid default null
)
returns void
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_contract  crm.contracts%rowtype;
  v_opportunity crm.opportunities%rowtype;
  v_lead      crm.leads%rowtype;
  v_items     jsonb;
  v_seq       bigint;
  v_actor     uuid;
begin
  if not core.current_role_has_permission('crm.contract.sign') then
    raise exception 'Missing permission: crm.contract.sign';
  end if;

  if p_signed_by_name is null or length(trim(p_signed_by_name)) = 0 then
    raise exception 'The customer''s signed name is required to mark a Contract as Signed.';
  end if;

  v_actor := core.current_user_id();

  select * into v_contract from crm.contracts where id = p_contract_id for update;

  if not found then
    raise exception 'Contract % not found, or not visible to the current user.', p_contract_id;
  end if;

  if v_contract.status <> 'sent' then
    raise exception 'Contract % cannot be signed from status "%": only sent may transition to signed.',
      p_contract_id, v_contract.status;
  end if;

  select * into v_opportunity from crm.opportunities where id = v_contract.opportunity_id;
  select * into v_lead from crm.leads where id = v_opportunity.lead_id;

  update crm.contracts
  set status = 'signed', signed_at = now(), signed_by_name = p_signed_by_name,
      updated_at = now(), updated_by = v_actor
  where id = p_contract_id;

  if not found then
    raise exception 'Not permitted to sign Contract %, or it no longer exists.', p_contract_id;
  end if;

  select jsonb_agg(jsonb_build_object(
    'product_name', product_name, 'quantity', quantity, 'unit_price', unit_price,
    'line_total', line_total, 'product_type', product_type, 'course_category', course_category
  )) into v_items
  from crm.contract_items
  where contract_id = p_contract_id;

  select coalesce(max(sequence_number), 0) + 1 into v_seq from core.domain_events where aggregate_id = p_contract_id;

  insert into core.domain_events (
    aggregate_id, aggregate_type, event_name, payload, sequence_number, published_by_module,
    company_id, branch_id, correlation_id, actor_id
  ) values (
    p_contract_id, 'contract', 'ContractSigned',
    jsonb_build_object(
      'contract_id', p_contract_id, 'opportunity_id', v_contract.opportunity_id,
      'line_items', coalesce(v_items, '[]'::jsonb),
      'customer_name', coalesce(v_lead.full_name, p_signed_by_name),
      'customer_email', v_lead.email, 'customer_phone', v_lead.phone,
      'assigned_to', v_contract.assigned_to
    ),
    v_seq, 'crm', v_contract.company_id, v_contract.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function crm.mark_contract_signed(uuid, text, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- education.handle_contract_signed() -- now builds REAL criteria from
-- course_category instead of always passing '{}'. Same signature, same
-- idempotency/processed_events shape, same Student-creation logic --
-- only the criteria passed to create_checklist_instance() changes.
-- ----------------------------------------------------------------------------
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
  v_course_category    text;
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
      -- First education line item's own course_category wins if a
      -- Contract somehow mixes categories -- a real business-rule
      -- decision (which category "wins" for a mixed Contract) would be
      -- needed for that edge case; not guessed at here.
      if v_course_category is null then
        v_course_category := v_item->>'course_category';
      end if;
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

  perform documents.create_checklist_instance(
    'education', 'education_enrollment', v_student_id, p_company_id, p_branch_id,
    case when v_course_category is not null
      then jsonb_build_object('course_category', v_course_category)
      else '{}'::jsonb
    end,
    p_assigned_to
  );

  perform core.publish_domain_event(
    v_student_id, 'student', 'StudentEnrolled',
    jsonb_build_object(
      'student_id', v_student_id, 'contract_id', p_contract_id, 'opportunity_id', p_opportunity_id,
      'student_code', v_student_code, 'course_category', v_course_category
    ),
    'education', p_company_id, p_branch_id, null, p_assigned_to
  );

  insert into education.processed_events (event_id, subscriber_name) values (p_event_id, v_subscriber_name);

  return v_student_id;
end;
$$;

revoke all on function education.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, jsonb, text, text, text, uuid) from public;
grant execute on function education.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, jsonb, text, text, text, uuid) to service_role;
