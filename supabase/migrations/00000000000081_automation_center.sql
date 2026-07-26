-- ============================================================================
-- Migration 081: Automation Center (Milestone 15).
--
-- SCOPE DECISION, made explicit rather than silently guessed: "Email
-- automation" cannot actually SEND an email -- no email provider
-- (Resend/SendGrid/SES/etc.) is configured anywhere in this codebase, and
-- picking one plus its credentials is a real business/infrastructure
-- decision this migration should not invent. What IS built: the full
-- rule engine (event triggers -> actions), Task automation and Reminder
-- automation as genuinely working features (both create real
-- activities.activities rows via the existing engine, no new
-- infrastructure needed), and an Email automation action type that
-- reaches a real, honest stopping point: it renders the email content and
-- queues it in automation.email_outbox with status 'queued' -- never
-- claims to have sent anything. Wiring outbox -> an actual provider is
-- flagged in the milestone report as the one remaining decision.
--
-- Reuses the Event Bus dispatcher's EXISTING registry-based extension
-- point (supabase/functions/event-dispatcher/index.ts's
-- SUBSCRIBER_REGISTRY) -- adding automation.process_event() as another
-- registered handler per event_name, the identical pattern Finance/
-- Education/Immigration already each used for ContractSigned. This is
-- additive registration, not a change to the dispatcher's own dispatch
-- loop/retry/backoff mechanics.
-- ============================================================================

create schema if not exists automation;

create table automation.rules (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references core.companies(id),
  branch_id      uuid not null references core.branches(id),

  name           text not null,
  trigger_event  text not null,
  action_type    text not null check (action_type in ('create_task', 'create_reminder', 'send_email')),
  action_config  jsonb not null default '{}'::jsonb,
  status         text not null default 'active' check (status in ('active', 'inactive')),

  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  created_by     uuid references core.users(id),
  updated_by     uuid references core.users(id),
  deleted_at     timestamptz,
  deleted_by     uuid references core.users(id)
);

create index idx_automation_rules_company_branch on automation.rules (company_id, branch_id) where deleted_at is null;
create index idx_automation_rules_trigger on automation.rules (trigger_event) where status = 'active' and deleted_at is null;

create table automation.execution_log (
  id                uuid primary key default gen_random_uuid(),
  rule_id           uuid not null references automation.rules(id),
  triggered_by_event_id uuid,
  status            text not null check (status in ('success', 'failed', 'skipped')),
  details           text,
  created_at        timestamptz not null default now()
);

create index idx_automation_execution_log_rule on automation.execution_log (rule_id);

create table automation.email_outbox (
  id           uuid primary key default gen_random_uuid(),
  rule_id      uuid references automation.rules(id),
  company_id   uuid not null references core.companies(id),
  recipient    text,
  subject      text,
  body         text,
  status       text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  created_at   timestamptz not null default now()
);

create index idx_email_outbox_status on automation.email_outbox (status) where status = 'queued';

comment on table automation.email_outbox is
  'Email automation stops here, honestly, by design (migration 081): no '
  'email provider is configured anywhere in this codebase. Rows here are '
  'rendered and queued, never actually sent -- wiring this to a real '
  'provider (Resend/SendGrid/SES/etc.) is a business/infrastructure '
  'decision for a human to make, not something this migration guesses at.';

-- ----------------------------------------------------------------------------
-- Grants + RLS
-- ----------------------------------------------------------------------------
grant usage on schema automation to authenticated;
grant select, insert, update on all tables in schema automation to authenticated;
alter default privileges in schema automation grant select, insert, update on tables to authenticated;

grant usage on schema automation to service_role;
grant select, insert, update on all tables in schema automation to service_role;
alter default privileges in schema automation grant select, insert, update on tables to service_role;

alter table automation.rules enable row level security;
alter table automation.execution_log enable row level security;
alter table automation.email_outbox enable row level security;

create policy automation_rules_select on automation.rules for select to authenticated using (
  core.current_role_has_permission('automation.rule.view')
  and deleted_at is null and company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
);
create policy automation_rules_insert on automation.rules for insert to authenticated with check (
  core.current_role_has_permission('automation.rule.manage')
  and company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
);
create policy automation_rules_update on automation.rules for update to authenticated using (
  core.current_role_has_permission('automation.rule.manage')
  and company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
) with check (company_id = core.current_company_id());

create policy automation_execution_log_select on automation.execution_log for select to authenticated using (
  core.current_role_has_permission('automation.rule.view')
  and exists (
    select 1 from automation.rules r where r.id = execution_log.rule_id
    and r.company_id = core.current_company_id()
    and (core.current_cross_branch_visible() or r.branch_id = core.current_branch_id())
  )
);

create policy email_outbox_select on automation.email_outbox for select to authenticated using (
  core.current_role_has_permission('automation.rule.view')
  and company_id = core.current_company_id()
);

-- ----------------------------------------------------------------------------
-- Permissions
-- ----------------------------------------------------------------------------
insert into core.permissions (code, module, action, description) values
  ('automation.rule.view',   'automation', 'view',   'View Automation Rules'),
  ('automation.rule.manage', 'automation', 'update', 'Create/edit Automation Rules');

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  p.module = 'automation'
  and r.name in ('branch_manager', 'ceo', 'super_admin')
on conflict do nothing;

-- ----------------------------------------------------------------------------
-- automation.create_rule()
-- ----------------------------------------------------------------------------
create or replace function automation.create_rule(
  p_name text,
  p_trigger_event text,
  p_action_type text,
  p_action_config jsonb,
  p_company_id uuid,
  p_branch_id uuid,
  p_correlation_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = automation, core, public
as $$
declare
  v_rule_id uuid;
  v_actor uuid;
begin
  if not core.current_role_has_permission('automation.rule.manage') then
    raise exception 'Missing permission: automation.rule.manage';
  end if;

  if p_name is null or length(trim(p_name)) = 0 then
    raise exception 'An Automation Rule requires a name.';
  end if;

  if p_trigger_event is null or length(trim(p_trigger_event)) = 0 then
    raise exception 'An Automation Rule requires a trigger event.';
  end if;

  v_actor := core.current_user_id();

  insert into automation.rules (company_id, branch_id, name, trigger_event, action_type, action_config, created_by)
  values (p_company_id, p_branch_id, p_name, p_trigger_event, p_action_type, coalesce(p_action_config, '{}'::jsonb), v_actor)
  returning id into v_rule_id;

  perform core.publish_domain_event(
    v_rule_id, 'automation_rule', 'AutomationRuleCreated',
    jsonb_build_object('rule_id', v_rule_id, 'name', p_name, 'trigger_event', p_trigger_event, 'action_type', p_action_type),
    'automation', p_company_id, p_branch_id, p_correlation_id, v_actor
  );

  return v_rule_id;
end;
$$;

grant execute on function automation.create_rule(text, text, text, jsonb, uuid, uuid, uuid) to authenticated;

create or replace function automation.toggle_rule(
  p_rule_id uuid,
  p_new_status text,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = automation, core, public
as $$
declare
  v_rule automation.rules%rowtype;
  v_actor uuid;
begin
  if not core.current_role_has_permission('automation.rule.manage') then
    raise exception 'Missing permission: automation.rule.manage';
  end if;

  if p_new_status not in ('active', 'inactive') then
    raise exception 'Invalid target status "%".', p_new_status;
  end if;

  v_actor := core.current_user_id();

  select * into v_rule from automation.rules where id = p_rule_id for update;

  if not found then
    raise exception 'Automation Rule % not found, or not visible to you.', p_rule_id;
  end if;

  if v_rule.status = p_new_status then
    raise exception 'Automation Rule % is already "%".', p_rule_id, p_new_status;
  end if;

  update automation.rules
  set status = p_new_status, updated_at = now(), updated_by = v_actor
  where id = p_rule_id;

  perform core.publish_domain_event(
    p_rule_id, 'automation_rule', 'AutomationRuleStatusChanged',
    jsonb_build_object('rule_id', p_rule_id, 'previous_status', v_rule.status, 'new_status', p_new_status),
    'automation', v_rule.company_id, v_rule.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function automation.toggle_rule(uuid, text, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- automation.process_event() — the generic event-trigger processor,
-- called by the Event Bus dispatcher (service_role) for every event whose
-- name has at least one active Rule. SECURITY DEFINER: like every other
-- ContractSigned handler (finance/education/immigration), this runs as
-- the dispatcher's service-role context reacting to an event that
-- already happened, not on behalf of an interactively-authenticated user
-- session — the same justified exception documented for those handlers.
-- ----------------------------------------------------------------------------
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

        perform activities.create_activity(
          p_aggregate_type, p_aggregate_id, v_activity_type, v_subject, null, v_due_at,
          p_company_id, v_rule.branch_id, p_actor_id, null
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

revoke all on function automation.process_event(uuid, text, uuid, text, jsonb, uuid, uuid, uuid) from public;
grant execute on function automation.process_event(uuid, text, uuid, text, jsonb, uuid, uuid, uuid) to service_role;
