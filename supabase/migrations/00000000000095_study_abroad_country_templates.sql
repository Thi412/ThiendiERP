-- ============================================================================
-- Migration 095: Country-specific study-abroad Checklist Templates
-- (Canada, France, Belgium, Taiwan) + threading `country` through the
-- same Quotation -> Contract -> ContractSigned -> Checklist Template
-- auto-selection chain established for course_category (migration 092).
--
-- Without this, 4 templates that all shared criteria =
-- {"course_category":"study_abroad"} would tie for "best match" --
-- documents.create_checklist_instance() couldn't tell them apart. Country
-- becomes a second, independent criteria key alongside course_category.
--
-- Checklist content transcribed from the person's own real-world
-- checklist for their team's actual practice (Canada/France/Belgium/
-- Taiwan) -- not invented. Grouped into the 8 categories they specified
-- via a "[Group] " label prefix, since checklist_template_items has no
-- separate category column (kept additive rather than widening that
-- table's schema for a purely cosmetic grouping).
-- ============================================================================

alter table crm.quotation_items add column country text;
alter table crm.contract_items add column country text;

comment on column crm.quotation_items.country is
  'Destination country for a study_abroad line item (e.g. "Canada",
  "France", "Belgium", "Taiwan") -- threaded through to Contract ->
  ContractSigned -> Checklist Template auto-selection (migration 095),
  alongside course_category (migration 092). NULL for non-education
  items or items not yet classified.';

-- ----------------------------------------------------------------------------
-- crm.create_quotation_draft() -- same signature, now also reads country.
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
      course_category, country, sort_order
    ) values (
      v_quotation_id,
      v_item->>'product_name',
      v_item->>'description',
      (v_item->>'quantity')::numeric,
      (v_item->>'unit_price')::numeric,
      v_line_total,
      coalesce(v_item->>'product_type', 'other'),
      v_item->>'course_category',
      v_item->>'country',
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
-- crm.mark_opportunity_won() -- same signature, carries country through too.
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
      'product_type', qi.product_type, 'course_category', qi.course_category, 'country', qi.country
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
-- crm.upsert_draft_contract() -- same signature, copies country into
-- contract_items too.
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
        course_category, country, sort_order
      ) values (
        v_contract_id,
        v_item->>'product_name',
        v_item->>'description',
        (v_item->>'quantity')::numeric,
        (v_item->>'unit_price')::numeric,
        v_line_total,
        coalesce(v_item->>'product_type', 'other'),
        v_item->>'course_category',
        v_item->>'country',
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
-- crm.mark_contract_signed() -- same signature, ContractSigned payload
-- now also carries country.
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
    'line_total', line_total, 'product_type', product_type, 'course_category', course_category,
    'country', country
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
-- education.handle_contract_signed() -- same signature, criteria now
-- includes country alongside course_category when both are present.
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
  v_country             text;
  v_criteria            jsonb := '{}'::jsonb;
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
      if v_course_category is null then
        v_course_category := v_item->>'course_category';
      end if;
      if v_country is null then
        v_country := v_item->>'country';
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

  if v_course_category is not null then
    v_criteria := v_criteria || jsonb_build_object('course_category', v_course_category);
  end if;
  if v_country is not null then
    v_criteria := v_criteria || jsonb_build_object('country', v_country);
  end if;

  perform documents.create_checklist_instance(
    'education', 'education_enrollment', v_student_id, p_company_id, p_branch_id, v_criteria, p_assigned_to
  );

  perform core.publish_domain_event(
    v_student_id, 'student', 'StudentEnrolled',
    jsonb_build_object(
      'student_id', v_student_id, 'contract_id', p_contract_id, 'opportunity_id', p_opportunity_id,
      'student_code', v_student_code, 'course_category', v_course_category, 'country', v_country
    ),
    'education', p_company_id, p_branch_id, null, p_assigned_to
  );

  insert into education.processed_events (event_id, subscriber_name) values (p_event_id, v_subscriber_name);

  return v_student_id;
end;
$$;

revoke all on function education.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, jsonb, text, text, text, uuid) from public;
grant execute on function education.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, jsonb, text, text, text, uuid) to service_role;

-- ============================================================================
-- 4 country-specific study-abroad Checklist Templates -- content
-- transcribed as-provided. Grouped via a "[Group] " label prefix into
-- the 8 categories specified: Hồ sơ cá nhân, Hồ sơ học tập, Chứng chỉ
-- ngoại ngữ, Hồ sơ tài chính, Hồ sơ xin trường, Hồ sơ visa, Trước khi
-- bay, Đã nhập học. Items marked "(nếu có)"/"(nếu áp dụng)"/"(nếu yêu
-- cầu)" in the source are set is_required = false; everything else
-- required = true. due_in_days left NULL throughout -- no per-item
-- deadline was specified, and none is invented here.
--
-- One template per company: this migration seeds them for every
-- existing company (there is normally just one for this deployment),
-- inactive until explicitly activated -- matching create-template-form's
-- own default (is_active = false on creation) so nothing changes
-- behavior until someone reviews and turns each one on.
-- ============================================================================

do $$
declare
  v_company record;
  v_template_id uuid;
begin
  for v_company in select id from core.companies loop

    -- Idempotency guard: re-running this migration (or applying it
    -- twice by mistake) must never create duplicate templates for a
    -- company that already has them.
    if exists (
      select 1 from documents.checklist_templates
      where company_id = v_company.id and name = 'Du học Canada'
    ) then
      continue;
    end if;

    -- =====================================================================
    -- CANADA
    -- =====================================================================
    insert into documents.checklist_templates (company_id, module, name, description, criteria, is_active)
    values (
      v_company.id, 'education', 'Du học Canada',
      'Checklist hồ sơ du học Canada — cá nhân, học tập, ngoại ngữ, tài chính, xin trường, LOA, visa.',
      jsonb_build_object('course_category', 'study_abroad', 'country', 'Canada'), false
    )
    returning id into v_template_id;

    insert into documents.checklist_template_items (template_id, label, document_type, is_required, sort_order) values
      (v_template_id, '[Hồ sơ cá nhân] Hộ chiếu (còn hạn tối thiểu 2 năm)', 'Passport', true, 10),
      (v_template_id, '[Hồ sơ cá nhân] CCCD', 'ID Card', true, 11),
      (v_template_id, '[Hồ sơ cá nhân] Giấy khai sinh', 'Birth Certificate', true, 12),
      (v_template_id, '[Hồ sơ cá nhân] Hộ khẩu/Xác nhận cư trú', 'Residence Confirmation', true, 13),
      (v_template_id, '[Hồ sơ cá nhân] Ảnh 3.5x4.5 hoặc theo yêu cầu', 'Photo', true, 14),

      (v_template_id, '[Hồ sơ học tập] Học bạ THPT', 'Academic Transcript', true, 20),
      (v_template_id, '[Hồ sơ học tập] Bằng tốt nghiệp THPT', 'Diploma', true, 21),
      (v_template_id, '[Hồ sơ học tập] Bảng điểm Cao đẳng/Đại học', 'Transcript', false, 22),
      (v_template_id, '[Hồ sơ học tập] Bằng Đại học (nếu có)', 'Degree', false, 23),
      (v_template_id, '[Hồ sơ học tập] Chứng chỉ nghề (nếu có)', 'Vocational Certificate', false, 24),

      (v_template_id, '[Chứng chỉ ngoại ngữ] IELTS Academic', 'IELTS Certificate', false, 30),
      (v_template_id, '[Chứng chỉ ngoại ngữ] TOEFL', 'TOEFL Certificate', false, 31),
      (v_template_id, '[Chứng chỉ ngoại ngữ] PTE Academic', 'PTE Certificate', false, 32),
      (v_template_id, '[Chứng chỉ ngoại ngữ] Duolingo (nếu trường chấp nhận)', 'Duolingo Certificate', false, 33),
      (v_template_id, '[Chứng chỉ ngoại ngữ] TCF Canada / TEF Canada (chương trình tiếng Pháp)', 'TCF/TEF Canada Certificate', false, 34),

      (v_template_id, '[Hồ sơ tài chính] Sổ tiết kiệm', 'Savings Book', true, 40),
      (v_template_id, '[Hồ sơ tài chính] Giấy xác nhận số dư', 'Bank Balance Confirmation', true, 41),
      (v_template_id, '[Hồ sơ tài chính] Sao kê ngân hàng', 'Bank Statement', true, 42),
      (v_template_id, '[Hồ sơ tài chính] Giấy tờ nhà đất', 'Property Documents', false, 43),
      (v_template_id, '[Hồ sơ tài chính] Đăng ký xe', 'Vehicle Registration', false, 44),
      (v_template_id, '[Hồ sơ tài chính] Hợp đồng lao động', 'Labor Contract', false, 45),
      (v_template_id, '[Hồ sơ tài chính] Sao kê lương', 'Salary Statement', false, 46),
      (v_template_id, '[Hồ sơ tài chính] Giấy phép kinh doanh', 'Business License', false, 47),
      (v_template_id, '[Hồ sơ tài chính] Báo cáo thuế', 'Tax Report', false, 48),

      (v_template_id, '[Hồ sơ xin trường] Application Form', 'Application Form', true, 50),
      (v_template_id, '[Hồ sơ xin trường] SOP / Study Plan', 'Study Plan', true, 51),
      (v_template_id, '[Hồ sơ xin trường] CV', 'CV', true, 52),
      (v_template_id, '[Hồ sơ xin trường] Recommendation Letter', 'Recommendation Letter', true, 53),
      (v_template_id, '[Hồ sơ xin trường] Portfolio (nếu có)', 'Portfolio', false, 54),
      (v_template_id, '[Hồ sơ xin trường] Passport Scan', 'Passport Scan', true, 55),
      (v_template_id, '[Hồ sơ xin trường] Application Fee', 'Application Fee Receipt', true, 56),

      (v_template_id, '[Sau khi nhận LOA] Letter of Acceptance', 'LOA', true, 60),
      (v_template_id, '[Sau khi nhận LOA] Provincial Attestation Letter — PAL (nếu áp dụng)', 'PAL', false, 61),
      (v_template_id, '[Sau khi nhận LOA] Đóng học phí', 'Tuition Payment Receipt', true, 62),
      (v_template_id, '[Sau khi nhận LOA] GIC (nếu chương trình yêu cầu)', 'GIC', false, 63),

      (v_template_id, '[Hồ sơ visa] IMM Forms', 'IMM Forms', true, 70),
      (v_template_id, '[Hồ sơ visa] Passport', 'Passport', true, 71),
      (v_template_id, '[Hồ sơ visa] Biometrics', 'Biometrics', true, 72),
      (v_template_id, '[Hồ sơ visa] Medical Exam', 'Medical Exam', true, 73),
      (v_template_id, '[Hồ sơ visa] Police Certificate (nếu yêu cầu)', 'Police Certificate', false, 74),
      (v_template_id, '[Hồ sơ visa] Study Plan', 'Study Plan', true, 75),
      (v_template_id, '[Hồ sơ visa] Financial Documents', 'Financial Documents', true, 76),
      (v_template_id, '[Hồ sơ visa] Visa Fee', 'Visa Fee Receipt', true, 77),
      (v_template_id, '[Hồ sơ visa] Biometrics Fee', 'Biometrics Fee Receipt', true, 78);

    -- =====================================================================
    -- PHÁP (FRANCE)
    -- =====================================================================
    insert into documents.checklist_templates (company_id, module, name, description, criteria, is_active)
    values (
      v_company.id, 'education', 'Du học Pháp',
      'Checklist hồ sơ du học Pháp — cá nhân, học tập, ngoại ngữ, Campus France, tài chính, visa.',
      jsonb_build_object('course_category', 'study_abroad', 'country', 'France'), false
    )
    returning id into v_template_id;

    insert into documents.checklist_template_items (template_id, label, document_type, is_required, sort_order) values
      (v_template_id, '[Hồ sơ cá nhân] Passport', 'Passport', true, 10),
      (v_template_id, '[Hồ sơ cá nhân] CCCD', 'ID Card', true, 11),
      (v_template_id, '[Hồ sơ cá nhân] Giấy khai sinh', 'Birth Certificate', true, 12),
      (v_template_id, '[Hồ sơ cá nhân] Ảnh', 'Photo', true, 13),

      (v_template_id, '[Hồ sơ học tập] Học bạ', 'Academic Transcript', true, 20),
      (v_template_id, '[Hồ sơ học tập] Bằng THPT', 'Diploma', true, 21),
      (v_template_id, '[Hồ sơ học tập] Bảng điểm', 'Transcript', true, 22),
      (v_template_id, '[Hồ sơ học tập] Bằng Đại học', 'Degree', false, 23),

      (v_template_id, '[Ngoại ngữ] DELF', 'DELF Certificate', false, 30),
      (v_template_id, '[Ngoại ngữ] DALF', 'DALF Certificate', false, 31),
      (v_template_id, '[Ngoại ngữ] TCF', 'TCF Certificate', false, 32),
      (v_template_id, '[Ngoại ngữ] IELTS (chương trình tiếng Anh)', 'IELTS Certificate', false, 33),

      (v_template_id, '[Hồ sơ Campus France] CV', 'CV', true, 40),
      (v_template_id, '[Hồ sơ Campus France] Lettre de motivation', 'Motivation Letter', true, 41),
      (v_template_id, '[Hồ sơ Campus France] Projet d''études', 'Study Project', true, 42),
      (v_template_id, '[Hồ sơ Campus France] Dossier Campus France', 'Campus France Dossier', true, 43),
      (v_template_id, '[Hồ sơ Campus France] Phí Campus France', 'Campus France Fee Receipt', true, 44),
      (v_template_id, '[Hồ sơ Campus France] Phỏng vấn Campus France', 'Campus France Interview Confirmation', true, 45),

      (v_template_id, '[Hồ sơ tài chính] Sổ tiết kiệm', 'Savings Book', true, 50),
      (v_template_id, '[Hồ sơ tài chính] Giấy bảo lãnh', 'Sponsor Letter', false, 51),
      (v_template_id, '[Hồ sơ tài chính] Chứng minh thu nhập', 'Income Proof', true, 52),
      (v_template_id, '[Hồ sơ tài chính] Cam kết tài trợ', 'Funding Commitment', false, 53),

      (v_template_id, '[Hồ sơ visa] France-Visas Form', 'France-Visas Form', true, 60),
      (v_template_id, '[Hồ sơ visa] Passport', 'Passport', true, 61),
      (v_template_id, '[Hồ sơ visa] Campus France Attestation', 'Campus France Attestation', true, 62),
      (v_template_id, '[Hồ sơ visa] Admission Letter', 'Admission Letter', true, 63),
      (v_template_id, '[Hồ sơ visa] Bảo hiểm', 'Insurance', true, 64),
      (v_template_id, '[Hồ sơ visa] Chỗ ở', 'Accommodation Proof', true, 65),
      (v_template_id, '[Hồ sơ visa] Vé máy bay (nếu cần)', 'Flight Ticket', false, 66);

    -- =====================================================================
    -- BỈ (BELGIUM)
    -- =====================================================================
    insert into documents.checklist_templates (company_id, module, name, description, criteria, is_active)
    values (
      v_company.id, 'education', 'Du học Bỉ',
      'Checklist hồ sơ du học Bỉ — cá nhân, học tập, ngoại ngữ, xin trường, tài chính, visa.',
      jsonb_build_object('course_category', 'study_abroad', 'country', 'Belgium'), false
    )
    returning id into v_template_id;

    insert into documents.checklist_template_items (template_id, label, document_type, is_required, sort_order) values
      (v_template_id, '[Hồ sơ cá nhân] Passport', 'Passport', true, 10),
      (v_template_id, '[Hồ sơ cá nhân] CCCD', 'ID Card', true, 11),
      (v_template_id, '[Hồ sơ cá nhân] Giấy khai sinh', 'Birth Certificate', true, 12),

      (v_template_id, '[Hồ sơ học tập] Học bạ', 'Academic Transcript', true, 20),
      (v_template_id, '[Hồ sơ học tập] Bằng tốt nghiệp', 'Diploma', true, 21),
      (v_template_id, '[Hồ sơ học tập] Bảng điểm', 'Transcript', true, 22),
      (v_template_id, '[Hồ sơ học tập] Bằng Đại học', 'Degree', false, 23),

      (v_template_id, '[Ngoại ngữ] IELTS', 'IELTS Certificate', false, 30),
      (v_template_id, '[Ngoại ngữ] TOEFL', 'TOEFL Certificate', false, 31),
      (v_template_id, '[Ngoại ngữ] DELF', 'DELF Certificate', false, 32),
      (v_template_id, '[Ngoại ngữ] TCF', 'TCF Certificate', false, 33),

      (v_template_id, '[Hồ sơ xin trường] Motivation Letter', 'Motivation Letter', true, 40),
      (v_template_id, '[Hồ sơ xin trường] CV', 'CV', true, 41),
      (v_template_id, '[Hồ sơ xin trường] Recommendation Letter', 'Recommendation Letter', true, 42),
      (v_template_id, '[Hồ sơ xin trường] Passport', 'Passport', true, 43),
      (v_template_id, '[Hồ sơ xin trường] Portfolio (nếu có)', 'Portfolio', false, 44),

      (v_template_id, '[Tài chính] Proof of Funds', 'Proof of Funds', true, 50),
      (v_template_id, '[Tài chính] Sponsor Letter', 'Sponsor Letter', false, 51),
      (v_template_id, '[Tài chính] Income Documents', 'Income Documents', true, 52),
      (v_template_id, '[Tài chính] Bank Statement', 'Bank Statement', true, 53),

      (v_template_id, '[Visa] Visa D', 'Visa D', true, 60),
      (v_template_id, '[Visa] Medical Certificate', 'Medical Certificate', true, 61),
      (v_template_id, '[Visa] Criminal Record', 'Criminal Record', true, 62),
      (v_template_id, '[Visa] Insurance', 'Insurance', true, 63),
      (v_template_id, '[Visa] Accommodation', 'Accommodation Proof', true, 64);

    -- =====================================================================
    -- ĐÀI LOAN (TAIWAN)
    -- =====================================================================
    insert into documents.checklist_templates (company_id, module, name, description, criteria, is_active)
    values (
      v_company.id, 'education', 'Du học Đài Loan',
      'Checklist hồ sơ du học Đài Loan — cá nhân, học tập, ngoại ngữ (bao gồm HSK), xin trường, tài chính, visa.',
      jsonb_build_object('course_category', 'study_abroad', 'country', 'Taiwan'), false
    )
    returning id into v_template_id;

    insert into documents.checklist_template_items (template_id, label, document_type, is_required, sort_order) values
      (v_template_id, '[Hồ sơ cá nhân] Passport', 'Passport', true, 10),
      (v_template_id, '[Hồ sơ cá nhân] CCCD', 'ID Card', true, 11),
      (v_template_id, '[Hồ sơ cá nhân] Giấy khai sinh', 'Birth Certificate', true, 12),
      (v_template_id, '[Hồ sơ cá nhân] Ảnh', 'Photo', true, 13),

      (v_template_id, '[Hồ sơ học tập] Học bạ', 'Academic Transcript', true, 20),
      (v_template_id, '[Hồ sơ học tập] Bằng THPT', 'Diploma', true, 21),
      (v_template_id, '[Hồ sơ học tập] Bảng điểm', 'Transcript', true, 22),
      (v_template_id, '[Hồ sơ học tập] Bằng Đại học', 'Degree', false, 23),

      (v_template_id, '[Ngoại ngữ] TOCFL', 'TOCFL Certificate', false, 30),
      (v_template_id, '[Ngoại ngữ] IELTS', 'IELTS Certificate', false, 31),
      (v_template_id, '[Ngoại ngữ] TOEIC', 'TOEIC Certificate', false, 32),
      (v_template_id, '[Ngoại ngữ] HSK (nếu học chương trình tiếng Trung)', 'HSK Certificate', false, 33),

      (v_template_id, '[Hồ sơ xin trường] Application Form', 'Application Form', true, 40),
      (v_template_id, '[Hồ sơ xin trường] Study Plan', 'Study Plan', true, 41),
      (v_template_id, '[Hồ sơ xin trường] CV', 'CV', true, 42),
      (v_template_id, '[Hồ sơ xin trường] Recommendation Letter', 'Recommendation Letter', true, 43),
      (v_template_id, '[Hồ sơ xin trường] Passport', 'Passport', true, 44),

      (v_template_id, '[Hồ sơ tài chính] Sổ tiết kiệm', 'Savings Book', true, 50),
      (v_template_id, '[Hồ sơ tài chính] Chứng minh thu nhập', 'Income Proof', true, 51),
      (v_template_id, '[Hồ sơ tài chính] Giấy bảo lãnh', 'Sponsor Letter', false, 52),
      (v_template_id, '[Hồ sơ tài chính] Sao kê ngân hàng', 'Bank Statement', true, 53),

      (v_template_id, '[Visa] Visa Resident', 'Resident Visa', true, 60),
      (v_template_id, '[Visa] Admission Letter', 'Admission Letter', true, 61),
      (v_template_id, '[Visa] Health Check', 'Health Check', true, 62),
      (v_template_id, '[Visa] Financial Documents', 'Financial Documents', true, 63),
      (v_template_id, '[Visa] Insurance (nếu yêu cầu)', 'Insurance', false, 64);

  end loop;
end $$;
