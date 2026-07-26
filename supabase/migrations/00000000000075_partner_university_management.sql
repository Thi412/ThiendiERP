-- ============================================================================
-- Migration 075: Partner & University Management (Milestone 11).
--
-- A genuinely new module -- unlike Milestones 6-10, there is no prior
-- schema or ContractSigned subscriber to build on. Partners, Universities,
-- and Agreements are master/reference data entered directly by staff, not
-- created by any event.
--
-- Schema choice: a dedicated `partners` schema (own module, like crm/
-- finance/education/immigration), not nested under crm -- Partners and
-- Universities are referenced by multiple modules (a University by
-- Education, a referral Partner by CRM's own Lead source) and shouldn't
-- be owned by any one of them (PROJECT_DOCUMENTATION.md §6's module
-- boundary principle).
--
-- Commission structure: modeled as a single commission_rate (percentage)
-- on the Agreement itself, not a separate tiered-rules table -- no real
-- tiered/product-specific commission requirement was specified, and
-- inventing one would be fabricating a business rule this milestone
-- wasn't given. A flat rate per Agreement is the honest, minimal
-- interpretation; extending to tiers later is a additive schema change,
-- not a redesign.
-- ============================================================================

create schema if not exists partners;

create table partners.partners (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references core.companies(id),
  branch_id      uuid not null references core.branches(id),

  partner_type   text not null check (partner_type in ('agent', 'referral_source', 'affiliate', 'other')),
  name           text not null,
  contact_name   text,
  contact_email  text,
  contact_phone  text,
  status         text not null default 'active' check (status in ('active', 'inactive')),
  default_commission_rate numeric(5,2) not null default 0 check (default_commission_rate >= 0 and default_commission_rate <= 100),
  notes          text,

  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  created_by     uuid references core.users(id),
  updated_by     uuid references core.users(id),
  deleted_at     timestamptz,
  deleted_by     uuid references core.users(id)
);

create index idx_partners_company_branch on partners.partners (company_id, branch_id) where deleted_at is null;
create index idx_partners_status on partners.partners (status) where deleted_at is null;

create table partners.universities (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references core.companies(id),
  branch_id      uuid not null references core.branches(id),

  name           text not null,
  country        text,
  website        text,
  contact_name   text,
  contact_email  text,
  contact_phone  text,
  status         text not null default 'active' check (status in ('active', 'inactive')),
  notes          text,

  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  created_by     uuid references core.users(id),
  updated_by     uuid references core.users(id),
  deleted_at     timestamptz,
  deleted_by     uuid references core.users(id)
);

create index idx_universities_company_branch on partners.universities (company_id, branch_id) where deleted_at is null;
create index idx_universities_status on partners.universities (status) where deleted_at is null;

create table partners.agreements (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references core.companies(id),
  branch_id      uuid not null references core.branches(id),

  partner_id     uuid references partners.partners(id),
  university_id  uuid references partners.universities(id),

  title          text not null,
  commission_rate numeric(5,2) not null default 0 check (commission_rate >= 0 and commission_rate <= 100),
  start_date     date not null,
  end_date       date,
  status         text not null default 'draft' check (status in ('draft', 'active', 'expired', 'terminated')),
  terms          text,

  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  created_by     uuid references core.users(id),
  updated_by     uuid references core.users(id),
  deleted_at     timestamptz,
  deleted_by     uuid references core.users(id),

  constraint agreements_has_a_party check (partner_id is not null or university_id is not null)
);

create index idx_agreements_company_branch on partners.agreements (company_id, branch_id) where deleted_at is null;
create index idx_agreements_partner on partners.agreements (partner_id) where deleted_at is null;
create index idx_agreements_university on partners.agreements (university_id) where deleted_at is null;
create index idx_agreements_status on partners.agreements (status) where deleted_at is null;

-- ----------------------------------------------------------------------------
-- Grants + RLS -- same four-layer shape as every other module.
-- ----------------------------------------------------------------------------
grant usage on schema partners to authenticated;
grant select, insert, update on all tables in schema partners to authenticated;
alter default privileges in schema partners grant select, insert, update on tables to authenticated;

grant usage on schema partners to service_role;
grant select, insert, update on all tables in schema partners to service_role;
alter default privileges in schema partners grant select, insert, update on tables to service_role;

alter table partners.partners enable row level security;
alter table partners.universities enable row level security;
alter table partners.agreements enable row level security;

create policy partners_select on partners.partners for select to authenticated using (
  core.current_role_has_permission('partners.partner.view')
  and deleted_at is null and company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
);
create policy partners_insert on partners.partners for insert to authenticated with check (
  core.current_role_has_permission('partners.partner.create')
  and company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
);
create policy partners_update on partners.partners for update to authenticated using (
  core.current_role_has_permission('partners.partner.update')
  and company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
) with check (company_id = core.current_company_id());

create policy universities_select on partners.universities for select to authenticated using (
  core.current_role_has_permission('partners.university.view')
  and deleted_at is null and company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
);
create policy universities_insert on partners.universities for insert to authenticated with check (
  core.current_role_has_permission('partners.university.create')
  and company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
);
create policy universities_update on partners.universities for update to authenticated using (
  core.current_role_has_permission('partners.university.update')
  and company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
) with check (company_id = core.current_company_id());

create policy agreements_select on partners.agreements for select to authenticated using (
  core.current_role_has_permission('partners.agreement.view')
  and deleted_at is null and company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
);
create policy agreements_insert on partners.agreements for insert to authenticated with check (
  core.current_role_has_permission('partners.agreement.create')
  and company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
);
create policy agreements_update on partners.agreements for update to authenticated using (
  core.current_role_has_permission('partners.agreement.manage_status')
  and company_id = core.current_company_id()
  and (core.current_cross_branch_visible() or branch_id = core.current_branch_id())
) with check (company_id = core.current_company_id());

-- ----------------------------------------------------------------------------
-- Permissions
-- ----------------------------------------------------------------------------
insert into core.permissions (code, module, action, description) values
  ('partners.partner.view',   'partners', 'view',   'View Partners'),
  ('partners.partner.create', 'partners', 'create', 'Create a new Partner'),
  ('partners.partner.update', 'partners', 'update', 'Edit a Partner'),
  ('partners.university.view',   'partners', 'view',   'View Universities'),
  ('partners.university.create', 'partners', 'create', 'Create a new University'),
  ('partners.university.update', 'partners', 'update', 'Edit a University'),
  ('partners.agreement.view',           'partners', 'view',   'View Agreements'),
  ('partners.agreement.create',         'partners', 'create', 'Create a new Agreement'),
  ('partners.agreement.manage_status',  'partners', 'update', 'Activate/expire/terminate an Agreement');

insert into core.role_permissions (role_id, permission_id)
select r.id, p.id
from core.roles r
cross join core.permissions p
where
  p.module = 'partners'
  and r.name in ('branch_manager', 'ceo', 'super_admin', 'sales_manager', 'academic_manager');

-- ----------------------------------------------------------------------------
-- Functions: create_partner / create_university / create_agreement /
-- update_agreement_status. Every one follows the established pattern:
-- explicit permission check, FOR UPDATE on transitions, event publishing
-- with branch_id/correlation_id/actor_id.
-- ----------------------------------------------------------------------------
create or replace function partners.create_partner(
  p_partner_type text,
  p_name text,
  p_contact_name text,
  p_contact_email text,
  p_contact_phone text,
  p_default_commission_rate numeric,
  p_company_id uuid,
  p_branch_id uuid,
  p_correlation_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = partners, core, public
as $$
declare
  v_partner_id uuid;
  v_actor uuid;
begin
  if not core.current_role_has_permission('partners.partner.create') then
    raise exception 'Missing permission: partners.partner.create';
  end if;

  if p_name is null or length(trim(p_name)) = 0 then
    raise exception 'A Partner requires a name.';
  end if;

  v_actor := core.current_user_id();

  insert into partners.partners (
    company_id, branch_id, partner_type, name, contact_name, contact_email, contact_phone,
    default_commission_rate, created_by
  ) values (
    p_company_id, p_branch_id, p_partner_type, p_name, p_contact_name, p_contact_email, p_contact_phone,
    coalesce(p_default_commission_rate, 0), v_actor
  )
  returning id into v_partner_id;

  perform core.publish_domain_event(
    v_partner_id, 'partner', 'PartnerCreated',
    jsonb_build_object('partner_id', v_partner_id, 'name', p_name, 'partner_type', p_partner_type),
    'partners', p_company_id, p_branch_id, p_correlation_id, v_actor
  );

  return v_partner_id;
end;
$$;

grant execute on function partners.create_partner(text, text, text, text, text, numeric, uuid, uuid, uuid) to authenticated;

create or replace function partners.create_university(
  p_name text,
  p_country text,
  p_website text,
  p_contact_email text,
  p_company_id uuid,
  p_branch_id uuid,
  p_correlation_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = partners, core, public
as $$
declare
  v_university_id uuid;
  v_actor uuid;
begin
  if not core.current_role_has_permission('partners.university.create') then
    raise exception 'Missing permission: partners.university.create';
  end if;

  if p_name is null or length(trim(p_name)) = 0 then
    raise exception 'A University requires a name.';
  end if;

  v_actor := core.current_user_id();

  insert into partners.universities (
    company_id, branch_id, name, country, website, contact_email, created_by
  ) values (
    p_company_id, p_branch_id, p_name, p_country, p_website, p_contact_email, v_actor
  )
  returning id into v_university_id;

  perform core.publish_domain_event(
    v_university_id, 'university', 'UniversityCreated',
    jsonb_build_object('university_id', v_university_id, 'name', p_name, 'country', p_country),
    'partners', p_company_id, p_branch_id, p_correlation_id, v_actor
  );

  return v_university_id;
end;
$$;

grant execute on function partners.create_university(text, text, text, text, uuid, uuid, uuid) to authenticated;

create or replace function partners.create_agreement(
  p_partner_id uuid,
  p_university_id uuid,
  p_title text,
  p_commission_rate numeric,
  p_start_date date,
  p_end_date date,
  p_terms text,
  p_company_id uuid,
  p_branch_id uuid,
  p_correlation_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = partners, core, public
as $$
declare
  v_agreement_id uuid;
  v_actor uuid;
begin
  if not core.current_role_has_permission('partners.agreement.create') then
    raise exception 'Missing permission: partners.agreement.create';
  end if;

  if p_partner_id is null and p_university_id is null then
    raise exception 'An Agreement requires at least a Partner or a University.';
  end if;

  if p_title is null or length(trim(p_title)) = 0 then
    raise exception 'An Agreement requires a title.';
  end if;

  v_actor := core.current_user_id();

  insert into partners.agreements (
    company_id, branch_id, partner_id, university_id, title, commission_rate, start_date, end_date, terms,
    created_by
  ) values (
    p_company_id, p_branch_id, p_partner_id, p_university_id, p_title, coalesce(p_commission_rate, 0),
    p_start_date, p_end_date, p_terms, v_actor
  )
  returning id into v_agreement_id;

  perform core.publish_domain_event(
    v_agreement_id, 'agreement', 'AgreementCreated',
    jsonb_build_object(
      'agreement_id', v_agreement_id, 'partner_id', p_partner_id, 'university_id', p_university_id,
      'title', p_title
    ),
    'partners', p_company_id, p_branch_id, p_correlation_id, v_actor
  );

  return v_agreement_id;
end;
$$;

grant execute on function partners.create_agreement(uuid, uuid, text, numeric, date, date, text, uuid, uuid, uuid) to authenticated;

create or replace function partners.update_agreement_status(
  p_agreement_id uuid,
  p_new_status text,
  p_correlation_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = partners, core, public
as $$
declare
  v_agreement partners.agreements%rowtype;
  v_actor uuid;
begin
  if not core.current_role_has_permission('partners.agreement.manage_status') then
    raise exception 'Missing permission: partners.agreement.manage_status';
  end if;

  if p_new_status not in ('draft', 'active', 'expired', 'terminated') then
    raise exception 'Invalid target status "%".', p_new_status;
  end if;

  v_actor := core.current_user_id();

  select * into v_agreement from partners.agreements where id = p_agreement_id for update;

  if not found then
    raise exception 'Agreement % not found, or not visible to you.', p_agreement_id;
  end if;

  if v_agreement.status in ('expired', 'terminated') then
    raise exception 'Agreement % is already % and cannot change status further.', p_agreement_id, v_agreement.status;
  end if;

  if v_agreement.status = p_new_status then
    raise exception 'Agreement % is already in status "%".', p_agreement_id, p_new_status;
  end if;

  update partners.agreements
  set status = p_new_status, updated_at = now(), updated_by = v_actor
  where id = p_agreement_id;

  if not found then
    raise exception 'Not permitted to update Agreement %, or it no longer exists.', p_agreement_id;
  end if;

  perform core.publish_domain_event(
    p_agreement_id, 'agreement', 'AgreementStatusChanged',
    jsonb_build_object('agreement_id', p_agreement_id, 'previous_status', v_agreement.status, 'new_status', p_new_status),
    'partners', v_agreement.company_id, v_agreement.branch_id, p_correlation_id, v_actor
  );
end;
$$;

grant execute on function partners.update_agreement_status(uuid, text, uuid) to authenticated;
