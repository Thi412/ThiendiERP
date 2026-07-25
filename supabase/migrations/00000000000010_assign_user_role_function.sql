-- ============================================================================
-- Migration 010: core.assign_user_role — Phase 1's worked example of the
-- transactional outbox pattern (PROJECT_DOCUMENTATION.md §8.1).
--
-- A single PostgREST/supabase-js call is one HTTP round trip, not
-- automatically one DB transaction spanning two separate .from(...).insert()
-- calls. To guarantee "the event is written in the SAME transaction as the
-- state change" (so it can never be lost even on a crash immediately after),
-- Phase 1's one real example does both the state change AND the event
-- publish inside a single Postgres function, invoked via one RPC call.
--
-- SECURITY INVOKER (not DEFINER): this function runs with the CALLER's own
-- privileges, so core.users' RLS policy (migration 008) still governs
-- whether the update is allowed at all — there is no privileged bypass
-- hiding inside this function.
-- ============================================================================

create or replace function core.assign_user_role(
  p_target_user_id uuid,
  p_role_id uuid,
  p_branch_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = core, public
as $$
declare
  v_next_seq bigint;
  v_target_company_id uuid;
begin
  select company_id into v_target_company_id
  from core.users
  where id = p_target_user_id;

  update core.users
  set
    role_id    = p_role_id,
    branch_id  = coalesce(p_branch_id, branch_id),
    updated_at = now(),
    updated_by = core.current_user_id()
  where id = p_target_user_id;

  -- RLS's users_update policy (migration 008) still applies here because
  -- this function is SECURITY INVOKER. If the caller lacks
  -- 'core.users.manage' (and isn't updating themselves), the UPDATE above
  -- silently affects zero rows — caught here rather than misleadingly
  -- succeeding with no effect.
  if not found then
    raise exception
      'Not permitted to assign a role to this user, or the user does not exist.';
  end if;

  select coalesce(max(sequence_number), 0) + 1 into v_next_seq
  from core.domain_events
  where aggregate_id = p_target_user_id;

  -- Same transaction as the update above — this is the outbox guarantee.
  insert into core.domain_events (
    aggregate_id, aggregate_type, event_name, payload,
    sequence_number, published_by_module, company_id
  ) values (
    p_target_user_id,
    'user_role_assignment',
    'core.role_assigned',
    jsonb_build_object(
      'user_id', p_target_user_id,
      'role_id', p_role_id,
      'branch_id', p_branch_id
    ),
    v_next_seq,
    'core',
    v_target_company_id
  );
end;
$$;

grant execute on function core.assign_user_role(uuid, uuid, uuid) to authenticated;

comment on function core.assign_user_role is
  'Phase 1 worked example of the transactional outbox pattern '
  '(PROJECT_DOCUMENTATION.md §8.1): updates core.users and publishes '
  'core.role_assigned in one atomic transaction. Later modules (e.g. '
  'CRM publishing ContractSigned) follow this same shape: one Postgres '
  'function per meaningful state transition, doing the state change and the '
  'event insert together, invoked via a single RPC call from application code.';
