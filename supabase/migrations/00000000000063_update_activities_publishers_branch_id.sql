-- ============================================================================
-- Migration 063: update every activities.* publisher to pass p_branch_id.
-- Part of the migration 061 security patch series.
-- ============================================================================

drop function if exists activities.create_activity(text, uuid, text, text, text, timestamptz, uuid, uuid, uuid, uuid);

create or replace function activities.create_activity(
  p_owner_type    text,
  p_owner_id      uuid,
  p_activity_type text,
  p_subject       text,
  p_description   text,
  p_due_at        timestamptz,
  p_company_id    uuid,
  p_branch_id     uuid,
  p_assigned_to   uuid default null,
  p_correlation_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = activities, core, public
as $$
declare
  v_activity_id uuid;
  v_actor uuid;
begin
  if not core.current_role_has_permission('activities.activity.create') then
    raise exception 'Missing permission: activities.activity.create';
  end if;

  if p_subject is null or length(trim(p_subject)) = 0 then
    raise exception 'An Activity requires a subject.';
  end if;

  v_actor := core.current_user_id();

  insert into activities.activities (
    company_id, branch_id, owner_type, owner_id, activity_type, subject, description, due_at,
    assigned_to, created_by
  ) values (
    p_company_id, p_branch_id, p_owner_type, p_owner_id, p_activity_type, p_subject, p_description, p_due_at,
    coalesce(p_assigned_to, v_actor), v_actor
  )
  returning id into v_activity_id;

  perform core.publish_domain_event(
    v_activity_id, 'activity', 'ActivityCreated',
    jsonb_build_object(
      'activity_id', v_activity_id, 'owner_type', p_owner_type, 'owner_id', p_owner_id,
      'activity_type', p_activity_type, 'subject', p_subject
    ),
    'activities', p_company_id, p_branch_id, p_correlation_id, v_actor
  );

  return v_activity_id;
end;
$$;

grant execute on function activities.create_activity(text, uuid, text, text, text, timestamptz, uuid, uuid, uuid, uuid) to authenticated;

create or replace function activities.complete_activity(
  p_activity_id    uuid,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = activities, core, public
as $$
declare
  v_activity activities.activities%rowtype;
  v_actor uuid;
begin
  if not core.current_role_has_permission('activities.activity.complete') then
    raise exception 'Missing permission: activities.activity.complete';
  end if;

  v_actor := core.current_user_id();

  select * into v_activity from activities.activities where id = p_activity_id for update;

  if not found then
    raise exception 'Activity % not found, or not visible to you.', p_activity_id;
  end if;

  if v_activity.status <> 'pending' then
    raise exception 'Activity % cannot be completed from status "%": only pending may transition to completed.',
      p_activity_id, v_activity.status;
  end if;

  update activities.activities
  set status = 'completed', completed_at = now(), completed_by = v_actor, updated_at = now(), updated_by = v_actor
  where id = p_activity_id;

  if not found then
    raise exception 'Not permitted to complete Activity %, or it no longer exists.', p_activity_id;
  end if;

  perform core.publish_domain_event(
    p_activity_id, 'activity', 'ActivityCompleted',
    jsonb_build_object(
      'activity_id', p_activity_id, 'owner_type', v_activity.owner_type, 'owner_id', v_activity.owner_id
    ),
    'activities', v_activity.company_id, v_activity.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function activities.complete_activity(uuid, uuid) to authenticated;

create or replace function activities.cancel_activity(
  p_activity_id    uuid,
  p_reason         text,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = activities, core, public
as $$
declare
  v_activity activities.activities%rowtype;
  v_actor uuid;
begin
  if not core.current_role_has_permission('activities.activity.complete') then
    raise exception 'Missing permission: activities.activity.complete';
  end if;

  v_actor := core.current_user_id();

  select * into v_activity from activities.activities where id = p_activity_id for update;

  if not found then
    raise exception 'Activity % not found, or not visible to you.', p_activity_id;
  end if;

  if v_activity.status <> 'pending' then
    raise exception 'Activity % cannot be cancelled from status "%": only pending may transition to cancelled.',
      p_activity_id, v_activity.status;
  end if;

  update activities.activities
  set status = 'cancelled', cancelled_reason = p_reason, updated_at = now(), updated_by = v_actor
  where id = p_activity_id;

  if not found then
    raise exception 'Not permitted to cancel Activity %, or it no longer exists.', p_activity_id;
  end if;

  perform core.publish_domain_event(
    p_activity_id, 'activity', 'ActivityCancelled',
    jsonb_build_object('activity_id', p_activity_id, 'reason', p_reason),
    'activities', v_activity.company_id, v_activity.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function activities.cancel_activity(uuid, text, uuid) to authenticated;

create or replace function activities.reassign_activity(
  p_activity_id     uuid,
  p_new_assigned_to uuid,
  p_correlation_id  uuid default null
)
returns void
language plpgsql
security invoker
set search_path = activities, core, public
as $$
declare
  v_activity activities.activities%rowtype;
  v_actor uuid;
  v_new_user record;
begin
  if not core.current_role_has_permission('activities.activity.reassign') then
    raise exception 'Missing permission: activities.activity.reassign';
  end if;

  v_actor := core.current_user_id();

  select * into v_activity from activities.activities where id = p_activity_id for update;

  if not found then
    raise exception 'Activity % not found, or not visible to you.', p_activity_id;
  end if;

  select * into v_new_user from core.users where id = p_new_assigned_to and company_id = v_activity.company_id;

  if not found then
    raise exception 'Target user % is not a valid user in this Activity''s company.', p_new_assigned_to;
  end if;

  if v_activity.assigned_to = p_new_assigned_to then
    raise exception 'Activity % is already assigned to that user.', p_activity_id;
  end if;

  update activities.activities
  set assigned_to = p_new_assigned_to, updated_at = now(), updated_by = v_actor
  where id = p_activity_id;

  if not found then
    raise exception 'Not permitted to reassign Activity %, or it no longer exists.', p_activity_id;
  end if;

  perform core.publish_domain_event(
    p_activity_id, 'activity', 'ActivityReassigned',
    jsonb_build_object(
      'activity_id', p_activity_id,
      'previous_assigned_to', v_activity.assigned_to,
      'new_assigned_to', p_new_assigned_to
    ),
    'activities', v_activity.company_id, v_activity.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function activities.reassign_activity(uuid, uuid, uuid) to authenticated;
