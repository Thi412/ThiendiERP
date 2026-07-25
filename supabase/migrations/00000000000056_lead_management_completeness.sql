-- ============================================================================
-- Migration 056: Lead Management completeness (CRM Core phase, Milestone 2).
-- Refs: CRM_IMPLEMENTATION_PLAN.md Milestone 2.
--
-- Two small, additive schema changes to crm.leads (approved as part of
-- this milestone's explicit "Tags" and "Next follow-up" scope):
--   - tags text[]            — a plain array column, not a separate
--                              many-to-many tags table. A full tag
--                              management system (shared tag vocabulary,
--                              tag colors, tag admin screen) is not what
--                              this milestone asked for; a lead-owned
--                              free-text array is the minimal capability
--                              that satisfies "Tags" on Lead Detail
--                              without inventing scope beyond it.
--   - next_follow_up_at      — nullable timestamptz, directly on the Lead.
--                              Deliberately NOT modeled as an Activity
--                              (Activities & Tasks is Milestone 4, not yet
--                              built) — "next follow-up" here is a single
--                              scheduling field on the Lead itself, kept
--                              separate from and not duplicating whatever
--                              Milestone 4 builds. If Milestone 4 later
--                              supersedes this with a real
--                              "next scheduled Activity" concept, that is
--                              a deliberate future decision, not something
--                              this migration should pre-empt.
-- ============================================================================

alter table crm.leads add column tags text[] not null default '{}';
alter table crm.leads add column next_follow_up_at timestamptz;

create index idx_leads_next_follow_up on crm.leads (next_follow_up_at) where deleted_at is null and next_follow_up_at is not null;

-- ----------------------------------------------------------------------------
-- crm.lead.reassign — new permission, manager-level only (matching the
-- Gap Analysis' own recommendation: "manage_team-holder-only by default").
-- ----------------------------------------------------------------------------
insert into core.permissions (code, module, action, description) values
  ('crm.lead.reassign', 'crm', 'update', 'Reassign a Lead to a different Sales Consultant');

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  p.code = 'crm.lead.reassign'
  and r.name in ('sales_manager', 'branch_manager', 'ceo', 'super_admin');

-- ----------------------------------------------------------------------------
-- crm.create_lead() — replaces the raw table INSERT the Create Lead
-- Server Action previously performed, so Lead creation and publishing
-- `LeadCreated` happen atomically (matching every other meaningful
-- business action in this codebase — never a bare INSERT with a
-- separately-called, non-atomic event publish bolted on afterward, which
-- would itself be the kind of "duplicate logic" this milestone's rules
-- ask to avoid). Uses core.publish_domain_event() (migration 055) —
-- Event Infrastructure itself is untouched, only a new call site.
-- ----------------------------------------------------------------------------
create or replace function crm.create_lead(
  p_full_name    text,
  p_phone        text,
  p_email        text,
  p_source       text,
  p_notes        text,
  p_company_id   uuid,
  p_branch_id    uuid
)
returns uuid
language plpgsql
security invoker
set search_path = crm, core, public
as $$
declare
  v_lead_id uuid;
  v_actor   uuid;
begin
  if not core.current_role_has_permission('crm.lead.create') then
    raise exception 'Missing permission: crm.lead.create';
  end if;

  v_actor := core.current_user_id();

  insert into crm.leads (
    company_id, branch_id, full_name, phone, email, source, notes, assigned_to, created_by
  ) values (
    p_company_id, p_branch_id, p_full_name, p_phone, p_email, p_source, p_notes, v_actor, v_actor
  )
  returning id into v_lead_id;

  perform core.publish_domain_event(
    v_lead_id, 'lead', 'LeadCreated',
    jsonb_build_object('lead_id', v_lead_id, 'full_name', p_full_name, 'source', p_source),
    'crm', p_company_id, null, v_actor
  );

  return v_lead_id;
end;
$$;

grant execute on function crm.create_lead(text, text, text, text, text, uuid, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- crm.reassign_lead() — Milestone 2's headline function. Explicit
-- permission check (crm.lead.reassign), an audit.audit_logs entry (this
-- codebase's existing, already-RLS-covered append-only audit table —
-- never a new, parallel audit mechanism), and a LeadReassigned domain
-- event carrying both correlation_id and actor_id, per this phase's
-- architecture decision that every event carries both.
-- ----------------------------------------------------------------------------
create or replace function crm.reassign_lead(
  p_lead_id        uuid,
  p_new_assigned_to uuid,
  p_correlation_id  uuid default null
)
returns void
language plpgsql
security invoker
set search_path = crm, core, audit, public
as $$
declare
  v_lead  crm.leads%rowtype;
  v_actor uuid;
  v_new_user record;
begin
  if not core.current_role_has_permission('crm.lead.reassign') then
    raise exception 'Missing permission: crm.lead.reassign';
  end if;

  v_actor := core.current_user_id();

  select * into v_lead from crm.leads where id = p_lead_id;

  if not found then
    raise exception 'Lead % not found, or not visible to you.', p_lead_id;
  end if;

  select * into v_new_user from core.users where id = p_new_assigned_to and company_id = v_lead.company_id;

  if not found then
    raise exception 'Target user % is not a valid user in this Lead''s company.', p_new_assigned_to;
  end if;

  if v_lead.assigned_to = p_new_assigned_to then
    raise exception 'Lead % is already assigned to that user.', p_lead_id;
  end if;

  update crm.leads
  set assigned_to = p_new_assigned_to, updated_at = now(), updated_by = v_actor
  where id = p_lead_id;

  if not found then
    raise exception 'Not permitted to reassign Lead %, or it no longer exists.', p_lead_id;
  end if;

  insert into audit.audit_logs (company_id, table_name, record_id, user_id, action, old_data, new_data)
  values (
    v_lead.company_id, 'crm.leads', p_lead_id, v_actor, 'update',
    jsonb_build_object('assigned_to', v_lead.assigned_to),
    jsonb_build_object('assigned_to', p_new_assigned_to)
  );

  perform core.publish_domain_event(
    p_lead_id, 'lead', 'LeadReassigned',
    jsonb_build_object(
      'lead_id', p_lead_id,
      'previous_assigned_to', v_lead.assigned_to,
      'new_assigned_to', p_new_assigned_to
    ),
    'crm', v_lead.company_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function crm.reassign_lead(uuid, uuid, uuid) to authenticated;
