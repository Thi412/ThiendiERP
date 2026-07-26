-- ============================================================================
-- Migration 070: Student Management (CRM Core continuation, Milestone 8).
--
-- Two additions:
--   1. education.handle_contract_signed() now publishes StudentEnrolled --
--      previously, Education's own subscriber created a Student row
--      without ever publishing a domain event of its own (unlike every
--      other module's "creates a record" handler). Found while scoping
--      this milestone: a Student Detail page's Timeline would otherwise
--      show nothing at all for the Student's own creation, and the
--      Timeline Engine's own stated goal explicitly lists Student as an
--      expected consumer.
--   2. education.update_student_status() -- the first real Student
--      mutation function. Students were, until now, 100% read-only from
--      the application layer (created only by the ContractSigned
--      subscriber; no UPDATE policy existed at all). Mirrors the
--      Contract Lifecycle's exact shape: explicit permission check,
--      FOR UPDATE locking, event publishing with branch_id/
--      correlation_id/actor_id.
-- ============================================================================

drop function if exists education.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, jsonb, text, text, text, uuid);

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
  v_seq                bigint;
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

  perform documents.create_checklist_instance(
    'education', 'education_enrollment', v_student_id, p_company_id, p_branch_id, '{}'::jsonb,
    p_assigned_to
  );

  -- NEW: StudentEnrolled -- the Student's own creation event, feeding the
  -- Timeline Engine. Uses core.publish_domain_event() directly rather
  -- than a raw INSERT, since this migration is written after that helper
  -- already exists (unlike the four historical publishers that predated
  -- it and needed migration 064's separate treatment).
  perform core.publish_domain_event(
    v_student_id, 'student', 'StudentEnrolled',
    jsonb_build_object(
      'student_id', v_student_id, 'contract_id', p_contract_id, 'opportunity_id', p_opportunity_id,
      'student_code', v_student_code
    ),
    'education', p_company_id, p_branch_id, null, p_assigned_to
  );

  insert into education.processed_events (event_id, subscriber_name) values (p_event_id, v_subscriber_name);

  return v_student_id;
end;
$$;

revoke all on function education.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, jsonb, text, text, text, uuid) from public;
grant execute on function education.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, jsonb, text, text, text, uuid) to service_role;

-- ----------------------------------------------------------------------------
-- education.student.manage_status permission + education.update_student_status()
-- -- the first real Student mutation. enrolled -> active -> completed, or
-- -> withdrawn (with a reason) from any non-terminal status, mirroring
-- crm.cancel_contract()'s exact shape.
-- ----------------------------------------------------------------------------
insert into core.permissions (code, module, action, description) values
  ('education.student.manage_status', 'education', 'update', 'Change a Student''s enrollment status');

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  p.code = 'education.student.manage_status'
  and r.name in ('academic_manager', 'branch_manager', 'ceo', 'super_admin');

-- education.students needs an UPDATE policy -- it never had one (100%
-- read-only until this migration). Same four-layer shape as every other
-- RLS-covered table, gated on the new permission.
create policy students_update on education.students
  for update
  to authenticated
  using (
    core.current_role_has_permission('education.student.manage_status')
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
  )
  with check (company_id = core.current_company_id());

create or replace function education.update_student_status(
  p_student_id     uuid,
  p_new_status     text,
  p_reason         text default null,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = education, core, public
as $$
declare
  v_student education.students%rowtype;
  v_actor uuid;
begin
  if not core.current_role_has_permission('education.student.manage_status') then
    raise exception 'Missing permission: education.student.manage_status';
  end if;

  if p_new_status not in ('enrolled', 'active', 'completed', 'withdrawn') then
    raise exception 'Invalid target status "%".', p_new_status;
  end if;

  if p_new_status = 'withdrawn' and (p_reason is null or length(trim(p_reason)) = 0) then
    raise exception 'A reason is required to withdraw a Student.';
  end if;

  v_actor := core.current_user_id();

  select * into v_student from education.students where id = p_student_id for update;

  if not found then
    raise exception 'Student % not found, or not visible to you.', p_student_id;
  end if;

  if v_student.status = 'withdrawn' or v_student.status = 'completed' then
    raise exception 'Student % is already % and cannot change status further.', p_student_id, v_student.status;
  end if;

  if v_student.status = p_new_status then
    raise exception 'Student % is already in status "%".', p_student_id, p_new_status;
  end if;

  update education.students
  set status = p_new_status, updated_at = now(), updated_by = v_actor
  where id = p_student_id;

  if not found then
    raise exception 'Not permitted to update Student %, or it no longer exists.', p_student_id;
  end if;

  perform core.publish_domain_event(
    p_student_id, 'student', 'StudentStatusChanged',
    jsonb_build_object(
      'student_id', p_student_id, 'previous_status', v_student.status, 'new_status', p_new_status,
      'reason', p_reason
    ),
    'education', v_student.company_id, v_student.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function education.update_student_status(uuid, text, text, uuid) to authenticated;
