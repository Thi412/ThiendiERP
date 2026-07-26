-- ============================================================================
-- Migration 080: HR Foundation functions (Milestone 13). Every function
-- follows the established pattern: explicit permission check, FOR UPDATE
-- on transitions, event publishing with branch_id/correlation_id/actor_id.
-- ============================================================================

create or replace function hr.create_department(
  p_name text,
  p_head_user_id uuid,
  p_company_id uuid,
  p_branch_id uuid,
  p_correlation_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = hr, core, public
as $$
declare
  v_department_id uuid;
  v_actor uuid;
begin
  if not core.current_role_has_permission('hr.department.create') then
    raise exception 'Missing permission: hr.department.create';
  end if;

  if p_name is null or length(trim(p_name)) = 0 then
    raise exception 'A Department requires a name.';
  end if;

  v_actor := core.current_user_id();

  insert into hr.departments (company_id, branch_id, name, head_user_id, created_by)
  values (p_company_id, p_branch_id, p_name, p_head_user_id, v_actor)
  returning id into v_department_id;

  perform core.publish_domain_event(
    v_department_id, 'department', 'DepartmentCreated',
    jsonb_build_object('department_id', v_department_id, 'name', p_name),
    'hr', p_company_id, p_branch_id, p_correlation_id, v_actor
  );

  return v_department_id;
end;
$$;

grant execute on function hr.create_department(text, uuid, uuid, uuid, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- Leave: submit (by the employee themselves) -> approve/reject (by
-- someone with hr.leave.approve) -> cancel (by the employee, while still
-- pending).
-- ----------------------------------------------------------------------------
create or replace function hr.submit_leave_request(
  p_leave_type text,
  p_start_date date,
  p_end_date date,
  p_reason text,
  p_company_id uuid,
  p_branch_id uuid,
  p_correlation_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = hr, core, public
as $$
declare
  v_leave_id uuid;
  v_actor uuid;
begin
  if not core.current_role_has_permission('hr.leave.request') then
    raise exception 'Missing permission: hr.leave.request';
  end if;

  if p_end_date < p_start_date then
    raise exception 'End date cannot be before start date.';
  end if;

  v_actor := core.current_user_id();

  insert into hr.leave_requests (company_id, branch_id, user_id, leave_type, start_date, end_date, reason)
  values (p_company_id, p_branch_id, v_actor, p_leave_type, p_start_date, p_end_date, p_reason)
  returning id into v_leave_id;

  perform core.publish_domain_event(
    v_leave_id, 'leave_request', 'LeaveRequested',
    jsonb_build_object(
      'leave_id', v_leave_id, 'leave_type', p_leave_type, 'start_date', p_start_date, 'end_date', p_end_date
    ),
    'hr', p_company_id, p_branch_id, p_correlation_id, v_actor
  );

  return v_leave_id;
end;
$$;

grant execute on function hr.submit_leave_request(text, date, date, text, uuid, uuid, uuid) to authenticated;

create or replace function hr.decide_leave_request(
  p_leave_id uuid,
  p_approve boolean,
  p_rejection_reason text default null,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = hr, core, public
as $$
declare
  v_leave hr.leave_requests%rowtype;
  v_actor uuid;
  v_new_status text;
begin
  if not core.current_role_has_permission('hr.leave.approve') then
    raise exception 'Missing permission: hr.leave.approve';
  end if;

  if not p_approve and (p_rejection_reason is null or length(trim(p_rejection_reason)) = 0) then
    raise exception 'A reason is required to reject a Leave request.';
  end if;

  v_actor := core.current_user_id();

  select * into v_leave from hr.leave_requests where id = p_leave_id for update;

  if not found then
    raise exception 'Leave request % not found, or not visible to you.', p_leave_id;
  end if;

  if v_leave.status <> 'pending' then
    raise exception 'Leave request % cannot be decided from status "%": only pending may transition.',
      p_leave_id, v_leave.status;
  end if;

  v_new_status := case when p_approve then 'approved' else 'rejected' end;

  update hr.leave_requests
  set status = v_new_status, approved_by = v_actor, approved_at = now(), rejection_reason = p_rejection_reason,
      updated_at = now()
  where id = p_leave_id;

  if not found then
    raise exception 'Not permitted to decide Leave request %, or it no longer exists.', p_leave_id;
  end if;

  perform core.publish_domain_event(
    p_leave_id, 'leave_request', case when p_approve then 'LeaveApproved' else 'LeaveRejected' end,
    jsonb_build_object('leave_id', p_leave_id, 'user_id', v_leave.user_id, 'reason', p_rejection_reason),
    'hr', v_leave.company_id, v_leave.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function hr.decide_leave_request(uuid, boolean, text, uuid) to authenticated;

create or replace function hr.cancel_leave_request(
  p_leave_id uuid,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = hr, core, public
as $$
declare
  v_leave hr.leave_requests%rowtype;
  v_actor uuid;
begin
  v_actor := core.current_user_id();

  select * into v_leave from hr.leave_requests where id = p_leave_id for update;

  if not found then
    raise exception 'Leave request % not found, or not visible to you.', p_leave_id;
  end if;

  if v_leave.user_id <> v_actor then
    raise exception 'You can only cancel your own Leave requests.';
  end if;

  if v_leave.status <> 'pending' then
    raise exception 'Leave request % cannot be cancelled from status "%": only pending may be cancelled.',
      p_leave_id, v_leave.status;
  end if;

  update hr.leave_requests
  set status = 'cancelled', updated_at = now()
  where id = p_leave_id;

  if not found then
    raise exception 'Not permitted to cancel Leave request %, or it no longer exists.', p_leave_id;
  end if;

  perform core.publish_domain_event(
    p_leave_id, 'leave_request', 'LeaveCancelled',
    jsonb_build_object('leave_id', p_leave_id, 'user_id', v_leave.user_id),
    'hr', v_leave.company_id, v_leave.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function hr.cancel_leave_request(uuid, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- Performance: create (draft, by a manager) -> submit (draft ->
-- submitted, visible to the reviewee) -> acknowledge (by the reviewee).
-- ----------------------------------------------------------------------------
create or replace function hr.create_performance_review(
  p_user_id uuid,
  p_review_period text,
  p_rating int,
  p_comments text,
  p_company_id uuid,
  p_branch_id uuid,
  p_correlation_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = hr, core, public
as $$
declare
  v_review_id uuid;
  v_actor uuid;
begin
  if not core.current_role_has_permission('hr.performance.create') then
    raise exception 'Missing permission: hr.performance.create';
  end if;

  if p_review_period is null or length(trim(p_review_period)) = 0 then
    raise exception 'A Performance Review requires a review period (e.g. "2026-Q1").';
  end if;

  v_actor := core.current_user_id();

  insert into hr.performance_reviews (company_id, branch_id, user_id, reviewer_id, review_period, rating, comments)
  values (p_company_id, p_branch_id, p_user_id, v_actor, p_review_period, p_rating, p_comments)
  returning id into v_review_id;

  perform core.publish_domain_event(
    v_review_id, 'performance_review', 'PerformanceReviewCreated',
    jsonb_build_object('review_id', v_review_id, 'user_id', p_user_id, 'review_period', p_review_period),
    'hr', p_company_id, p_branch_id, p_correlation_id, v_actor
  );

  return v_review_id;
end;
$$;

grant execute on function hr.create_performance_review(uuid, text, int, text, uuid, uuid, uuid) to authenticated;

create or replace function hr.submit_performance_review(
  p_review_id uuid,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = hr, core, public
as $$
declare
  v_review hr.performance_reviews%rowtype;
  v_actor uuid;
begin
  v_actor := core.current_user_id();

  select * into v_review from hr.performance_reviews where id = p_review_id for update;

  if not found then
    raise exception 'Performance Review % not found, or not visible to you.', p_review_id;
  end if;

  if v_review.reviewer_id <> v_actor and not core.current_role_has_permission('hr.performance.manage') then
    raise exception 'Only the reviewer (or HR) can submit this Performance Review.';
  end if;

  if v_review.status <> 'draft' then
    raise exception 'Performance Review % cannot be submitted from status "%": only draft may transition.',
      p_review_id, v_review.status;
  end if;

  update hr.performance_reviews
  set status = 'submitted', updated_at = now()
  where id = p_review_id;

  if not found then
    raise exception 'Not permitted to submit Performance Review %, or it no longer exists.', p_review_id;
  end if;

  perform core.publish_domain_event(
    p_review_id, 'performance_review', 'PerformanceReviewSubmitted',
    jsonb_build_object('review_id', p_review_id, 'user_id', v_review.user_id),
    'hr', v_review.company_id, v_review.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function hr.submit_performance_review(uuid, uuid) to authenticated;

create or replace function hr.acknowledge_performance_review(
  p_review_id uuid,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = hr, core, public
as $$
declare
  v_review hr.performance_reviews%rowtype;
  v_actor uuid;
begin
  v_actor := core.current_user_id();

  select * into v_review from hr.performance_reviews where id = p_review_id for update;

  if not found then
    raise exception 'Performance Review % not found, or not visible to you.', p_review_id;
  end if;

  if v_review.user_id <> v_actor then
    raise exception 'Only the reviewed employee can acknowledge this Performance Review.';
  end if;

  if v_review.status <> 'submitted' then
    raise exception 'Performance Review % cannot be acknowledged from status "%": only submitted may transition.',
      p_review_id, v_review.status;
  end if;

  update hr.performance_reviews
  set status = 'acknowledged', acknowledged_at = now(), updated_at = now()
  where id = p_review_id;

  if not found then
    raise exception 'Not permitted to acknowledge Performance Review %, or it no longer exists.', p_review_id;
  end if;

  perform core.publish_domain_event(
    p_review_id, 'performance_review', 'PerformanceReviewAcknowledged',
    jsonb_build_object('review_id', p_review_id, 'user_id', v_review.user_id),
    'hr', v_review.company_id, v_review.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function hr.acknowledge_performance_review(uuid, uuid) to authenticated;
