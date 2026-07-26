-- ============================================================================
-- Migration 082: fix automation.process_event() -- it called
-- activities.create_activity() (SECURITY INVOKER, requires an interactive
-- authenticated session holding activities.activity.create) directly.
-- Found immediately while verifying Milestone 15: the dispatcher runs as
-- service_role with no JWT/session context (a system action, like every
-- ContractSigned handler), so the permission check inside
-- create_activity() correctly failed -- not a security hole, but it meant
-- Task/Reminder automation never actually worked. Fixed by having this
-- SECURITY DEFINER function insert into activities.activities directly
-- and publish ActivityCreated itself, the exact same "system action
-- inserts directly, doesn't call the human-facing function" pattern
-- every ContractSigned handler (finance/education/immigration) already
-- uses for their own tables.
-- ============================================================================

create or replace function automation.process_event(
  p_event_id      uuid,
  p_event_name    text,
  p_aggregate_id  uuid,
  p_aggregate_type text,
  p_payload       jsonb,
  p_company_id    uuid,
  p_branch_id     uuid,
  p_actor_id      uuid default null
)
returns void
language plpgsql
security definer
set search_path = automation, activities, core, public
as $$
declare
  v_rule automation.rules%rowtype;
  v_subject text;
  v_due_at timestamptz;
  v_activity_type text;
  v_activity_id uuid;
begin
  for v_rule in
    select * from automation.rules
    where trigger_event = p_event_name
      and status = 'active'
      and company_id = p_company_id
      and deleted_at is null
  loop
    begin
      if v_rule.action_type in ('create_task', 'create_reminder') then
        v_subject := coalesce(v_rule.action_config->>'subject', v_rule.name);
        v_activity_type := case when v_rule.action_type = 'create_reminder' then 'follow_up' else 'task' end;
        v_due_at := now() + make_interval(days => coalesce((v_rule.action_config->>'due_in_days')::int, 1));

        insert into activities.activities (
          company_id, branch_id, owner_type, owner_id, activity_type, subject, due_at, assigned_to, created_by
        ) values (
          p_company_id, v_rule.branch_id, p_aggregate_type, p_aggregate_id, v_activity_type, v_subject, v_due_at,
          p_actor_id, p_actor_id
        )
        returning id into v_activity_id;

        perform core.publish_domain_event(
          v_activity_id, 'activity', 'ActivityCreated',
          jsonb_build_object(
            'activity_id', v_activity_id, 'owner_type', p_aggregate_type, 'owner_id', p_aggregate_id,
            'activity_type', v_activity_type, 'subject', v_subject, 'source', 'automation', 'rule_id', v_rule.id
          ),
          'automation', p_company_id, v_rule.branch_id, null, p_actor_id
        );

        insert into automation.execution_log (rule_id, triggered_by_event_id, status, details)
        values (v_rule.id, p_event_id, 'success', 'Created ' || v_activity_type || ': ' || v_subject);

      elsif v_rule.action_type = 'send_email' then
        insert into automation.email_outbox (rule_id, company_id, recipient, subject, body)
        values (
          v_rule.id, p_company_id,
          v_rule.action_config->>'recipient_field',
          coalesce(v_rule.action_config->>'subject', v_rule.name),
          coalesce(v_rule.action_config->>'body', '')
        );

        insert into automation.execution_log (rule_id, triggered_by_event_id, status, details)
        values (v_rule.id, p_event_id, 'success', 'Queued email to outbox (no provider configured -- not sent)');
      end if;

    exception when others then
      insert into automation.execution_log (rule_id, triggered_by_event_id, status, details)
      values (v_rule.id, p_event_id, 'failed', SQLERRM);
    end;
  end loop;
end;
$$;

grant execute on function automation.process_event(uuid, text, uuid, text, jsonb, uuid, uuid, uuid) to service_role;
