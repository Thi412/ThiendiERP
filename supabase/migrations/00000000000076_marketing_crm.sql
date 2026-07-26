-- ============================================================================
-- Migration 076: Marketing CRM (Milestone 12).
--
-- New `marketing` schema (own module, like partners) with campaigns.
-- Lead attribution is modeled as additive, nullable columns directly on
-- crm.leads (utm_source, utm_medium, utm_campaign, campaign_id) rather
-- than a separate attribution table -- a Lead already IS the attributed
-- entity; a parallel table mapping lead_id -> campaign_id would just be
-- a 1:1 duplicate of what these columns already express directly. This
-- touches CRM Core (frozen) but is purely additive (new nullable
-- columns, no existing behavior changed) -- the same class of change
-- already applied to crm.opportunities (expected_close_date/notes,
-- Milestone 3) and crm.leads itself (tags/next_follow_up_at,
-- Milestone 2).
-- ============================================================================

create schema if not exists marketing;

create table marketing.campaigns (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references core.companies(id),
  branch_id    uuid not null references core.branches(id),

  name         text not null,
  channel      text not null check (channel in ('facebook', 'tiktok', 'google', 'email', 'event', 'referral', 'other')),
  utm_campaign text,
  status       text not null default 'draft' check (status in ('draft', 'active', 'paused', 'completed')),
  budget       numeric(14,2),
  start_date   date,
  end_date     date,
  notes        text,

  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  created_by   uuid references core.users(id),
  updated_by   uuid references core.users(id),
  deleted_at   timestamptz,
  deleted_by   uuid references core.users(id)
);

create index idx_campaigns_company_branch on marketing.campaigns (company_id, branch_id) where deleted_at is null;
create index idx_campaigns_status on marketing.campaigns (status) where deleted_at is null;
create unique index idx_campaigns_utm_campaign on marketing.campaigns (company_id, utm_campaign) where utm_campaign is not null and deleted_at is null;

grant usage on schema marketing to authenticated;
grant select, insert, update on all tables in schema marketing to authenticated;
alter default privileges in schema marketing grant select, insert, update on tables to authenticated;

grant usage on schema marketing to service_role;
grant select, insert, update on all tables in schema marketing to service_role;
alter default privileges in schema marketing grant select, insert, update on tables to service_role;

alter table marketing.campaigns enable row level security;

create policy campaigns_select on marketing.campaigns for select to authenticated using (
  core.current_role_has_permission('marketing.campaign.view')
  and deleted_at is null and company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
);
create policy campaigns_insert on marketing.campaigns for insert to authenticated with check (
  core.current_role_has_permission('marketing.campaign.create')
  and company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
);
create policy campaigns_update on marketing.campaigns for update to authenticated using (
  core.current_role_has_permission('marketing.campaign.update')
  and company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
) with check (company_id = core.current_company_id());

insert into core.permissions (code, module, action, description) values
  ('marketing.campaign.view',   'marketing', 'view',   'View Campaigns'),
  ('marketing.campaign.create', 'marketing', 'create', 'Create a new Campaign'),
  ('marketing.campaign.update', 'marketing', 'update', 'Edit a Campaign and change its status');

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  p.module = 'marketing'
  and r.name in ('marketing_manager', 'marketing_executive', 'branch_manager', 'ceo', 'super_admin');

create or replace function marketing.create_campaign(
  p_name text,
  p_channel text,
  p_utm_campaign text,
  p_budget numeric,
  p_start_date date,
  p_end_date date,
  p_company_id uuid,
  p_branch_id uuid,
  p_correlation_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = marketing, core, public
as $$
declare
  v_campaign_id uuid;
  v_actor uuid;
begin
  if not core.current_role_has_permission('marketing.campaign.create') then
    raise exception 'Missing permission: marketing.campaign.create';
  end if;

  if p_name is null or length(trim(p_name)) = 0 then
    raise exception 'A Campaign requires a name.';
  end if;

  v_actor := core.current_user_id();

  insert into marketing.campaigns (
    company_id, branch_id, name, channel, utm_campaign, budget, start_date, end_date, created_by
  ) values (
    p_company_id, p_branch_id, p_name, p_channel, p_utm_campaign, p_budget, p_start_date, p_end_date, v_actor
  )
  returning id into v_campaign_id;

  perform core.publish_domain_event(
    v_campaign_id, 'campaign', 'CampaignCreated',
    jsonb_build_object('campaign_id', v_campaign_id, 'name', p_name, 'channel', p_channel),
    'marketing', p_company_id, p_branch_id, p_correlation_id, v_actor
  );

  return v_campaign_id;
end;
$$;

grant execute on function marketing.create_campaign(text, text, text, numeric, date, date, uuid, uuid, uuid) to authenticated;

create or replace function marketing.update_campaign_status(
  p_campaign_id uuid,
  p_new_status text,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = marketing, core, public
as $$
declare
  v_campaign marketing.campaigns%rowtype;
  v_actor uuid;
begin
  if not core.current_role_has_permission('marketing.campaign.update') then
    raise exception 'Missing permission: marketing.campaign.update';
  end if;

  if p_new_status not in ('draft', 'active', 'paused', 'completed') then
    raise exception 'Invalid target status "%".', p_new_status;
  end if;

  v_actor := core.current_user_id();

  select * into v_campaign from marketing.campaigns where id = p_campaign_id for update;

  if not found then
    raise exception 'Campaign % not found, or not visible to you.', p_campaign_id;
  end if;

  if v_campaign.status = 'completed' then
    raise exception 'Campaign % is already completed and cannot change status further.', p_campaign_id;
  end if;

  if v_campaign.status = p_new_status then
    raise exception 'Campaign % is already in status "%".', p_campaign_id, p_new_status;
  end if;

  update marketing.campaigns
  set status = p_new_status, updated_at = now(), updated_by = v_actor
  where id = p_campaign_id;

  if not found then
    raise exception 'Not permitted to update Campaign %, or it no longer exists.', p_campaign_id;
  end if;

  perform core.publish_domain_event(
    p_campaign_id, 'campaign', 'CampaignStatusChanged',
    jsonb_build_object('campaign_id', p_campaign_id, 'previous_status', v_campaign.status, 'new_status', p_new_status),
    'marketing', v_campaign.company_id, v_campaign.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function marketing.update_campaign_status(uuid, text, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- Lead Attribution: additive, nullable UTM + campaign_id columns on
-- crm.leads. campaign_id has no FK constraint to marketing.campaigns --
-- deliberately, matching this codebase's own "no cross-schema FK"
-- module-boundary rule (PROJECT_DOCUMENTATION.md §6), the same reasoning
-- already applied to every owner_type/owner_id polymorphic reference
-- (Checklist Engine, Activities, Timeline).
-- ----------------------------------------------------------------------------
alter table crm.leads add column utm_source text;
alter table crm.leads add column utm_medium text;
alter table crm.leads add column utm_campaign text;
alter table crm.leads add column campaign_id uuid;

create index idx_leads_campaign on crm.leads (campaign_id) where campaign_id is not null and deleted_at is null;

comment on column crm.leads.campaign_id is
  'References marketing.campaigns.id -- no FK constraint, per this '
  'codebase''s no-cross-schema-FK module boundary rule. NULL for Leads '
  'not attributed to a tracked Campaign (e.g. walk-in, referral).';

-- crm.create_lead() gains optional UTM/campaign params -- additive,
-- existing callers (with only the original 7 params) still work since
-- Postgres allows omitting trailing parameters that have defaults.
-- Explicit DROP first: adding parameters creates a new overload rather
-- than replacing the prior signature, the same lesson already applied
-- repeatedly this phase (migrations 066, 068).
drop function if exists crm.create_lead(text, text, text, text, text, uuid, uuid);

create or replace function crm.create_lead(
  p_full_name    text,
  p_phone        text,
  p_email        text,
  p_source       text,
  p_notes        text,
  p_company_id   uuid,
  p_branch_id    uuid,
  p_utm_source   text default null,
  p_utm_medium   text default null,
  p_utm_campaign text default null,
  p_campaign_id  uuid default null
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
    company_id, branch_id, full_name, phone, email, source, notes, assigned_to, created_by,
    utm_source, utm_medium, utm_campaign, campaign_id
  ) values (
    p_company_id, p_branch_id, p_full_name, p_phone, p_email, p_source, p_notes, v_actor, v_actor,
    p_utm_source, p_utm_medium, p_utm_campaign, p_campaign_id
  )
  returning id into v_lead_id;

  perform core.publish_domain_event(
    v_lead_id, 'lead', 'LeadCreated',
    jsonb_build_object(
      'lead_id', v_lead_id, 'full_name', p_full_name, 'source', p_source, 'campaign_id', p_campaign_id
    ),
    'crm', p_company_id, p_branch_id, null, v_actor
  );

  return v_lead_id;
end;
$$;

grant execute on function crm.create_lead(text, text, text, text, text, uuid, uuid, text, text, text, uuid) to authenticated;
