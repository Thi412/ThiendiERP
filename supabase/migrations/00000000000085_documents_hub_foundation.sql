-- ============================================================================
-- Migration 085: Documents Hub v1 -- foundation.
--
-- Per the explicit brief: reuse the Document Checklist Engine as-is, do
-- NOT restructure its existing tables/relationships, only add what is
-- genuinely missing. Every field already reachable via
-- checklist_instances.owner_type/owner_id/company_id/branch_id and
-- checklist_instance_items.document_type is exposed through a VIEW
-- (documents.hub_entries) as an alias, never duplicated as a physical
-- column -- duplicating already-derivable data would create a
-- synchronization risk this codebase has consistently avoided elsewhere
-- (see the reasoning already documented for owner_type/owner_id itself
-- never being duplicated across engines).
--
-- Columns genuinely added to documents.uploaded_files (nothing else
-- already carries these):
--   country        -- which country this document relates to; not
--                     derivable from any existing table today
--   expiry_date     -- the DOCUMENT's own expiry (a passport's expiry
--                     date), a fundamentally different concept from
--                     checklist_instance_items.due_date (when the
--                     checklist requires this item to be uploaded by)
--   issue_date      -- when the document was issued
--   tags            -- free-form, additive, same text[] pattern already
--                     used for crm.leads.tags
--   ocr_status      -- placeholder only; no OCR pipeline is wired up in
--                     this migration (per the brief: "OCR sẽ bổ sung
--                     sau"). Always 'not_started' until a real OCR
--                     integration exists.
--   ai_indexed      -- placeholder only; no AI/RAG indexing pipeline
--                     exists yet. Always false until that is built.
-- ============================================================================

alter table documents.uploaded_files add column country text;
alter table documents.uploaded_files add column expiry_date date;
alter table documents.uploaded_files add column issue_date date;
alter table documents.uploaded_files add column tags text[] not null default '{}';
alter table documents.uploaded_files add column ocr_status text not null default 'not_started'
  check (ocr_status in ('not_started', 'processing', 'completed', 'failed'));
alter table documents.uploaded_files add column ai_indexed boolean not null default false;

create index idx_uploaded_files_expiry on documents.uploaded_files (expiry_date)
  where deleted_at is null and expiry_date is not null;
create index idx_uploaded_files_country on documents.uploaded_files (country)
  where deleted_at is null and country is not null;

comment on column documents.uploaded_files.expiry_date is
  'The document''s OWN expiry (e.g. a passport''s expiry date) -- distinct '
  'from checklist_instance_items.due_date (when the checklist requires '
  'this item to be uploaded by). Added for Documents Hub v1.';
comment on column documents.uploaded_files.ocr_status is
  'Placeholder for a future OCR pipeline (migration 085) -- always '
  'not_started until a real OCR integration is wired up. Not populated '
  'by anything yet.';
comment on column documents.uploaded_files.ai_indexed is
  'Placeholder for a future AI/RAG document-search pipeline (migration '
  '085) -- always false until that pipeline exists.';

-- ----------------------------------------------------------------------------
-- documents.hub_entries -- the Hub's single read surface. One row per
-- uploaded file, with every already-derivable field (entity_type/
-- entity_id, owner_company_id/owner_branch_id, document_type, checklist
-- status) exposed as a plain alias via JOIN, never duplicated. Also
-- resolves a human-readable entity_name for the two owner_types that
-- currently have real checklist instances (student, immigration case) --
-- extending this to a future owner_type needs one more WHEN clause here,
-- never a change to the underlying engine.
--
-- SECURITY: a view over RLS-protected tables inherits the querying
-- user's own RLS automatically in Postgres (views run with the querying
-- role's privileges by default, i.e. security_invoker semantics for
-- plain views) -- confirmed explicitly below via security_invoker=true
-- (available since Postgres 15) so this is never accidentally relying on
-- the view owner's bypassed privileges.
-- ----------------------------------------------------------------------------
create view documents.hub_entries
with (security_invoker = true)
as
select
  f.id,
  f.version,
  f.bucket,
  f.storage_path,
  f.original_filename,
  f.mime_type,
  f.size_bytes,
  f.ai_verification_status,
  f.country,
  f.expiry_date,
  f.issue_date,
  f.tags,
  f.ocr_status,
  f.ai_indexed,
  f.uploaded_by,
  f.uploaded_at,

  cii.id as checklist_instance_item_id,
  cii.label as document_label,
  cii.document_type,
  cii.status as item_status,
  cii.is_required,

  ci.id as checklist_instance_id,
  ci.module,
  ci.owner_type as entity_type,
  ci.owner_id as entity_id,
  ci.company_id as owner_company_id,
  ci.branch_id as owner_branch_id,

  coalesce(edu.full_name, imm.applicant_name) as entity_name,
  coalesce(edu.student_code, imm.case_number) as entity_code

from documents.uploaded_files f
join documents.checklist_instance_items cii on cii.id = f.checklist_instance_item_id
join documents.checklist_instances ci on ci.id = cii.checklist_instance_id
left join education.students edu on ci.owner_type = 'education_enrollment' and edu.id = ci.owner_id
left join immigration.cases imm on ci.owner_type = 'immigration_case' and imm.id = ci.owner_id
where f.deleted_at is null;

comment on view documents.hub_entries is
  'Documents Hub v1 read surface (migration 085). One row per uploaded '
  'file, entity_type/entity_id/owner_company_id/owner_branch_id/'
  'document_type are plain aliases of the Checklist Engine''s own '
  'already-existing columns -- never physically duplicated. RLS is '
  'inherited automatically (security_invoker view) from '
  'documents.uploaded_files/checklist_instance_items/checklist_instances'' '
  'own existing policies -- this view grants no access beyond what a '
  'caller already has.';

grant select on documents.hub_entries to authenticated;

-- ----------------------------------------------------------------------------
-- documents.saved_views -- user-created Saved Views (brief #5) and
-- per-user table column layout (brief #4's "Save column layout") stored
-- in the same small table rather than a second one purely for column
-- state, per the brief's own "don't add schema you don't need" spirit.
-- The 8 default views (brief #5) are NOT rows in this table -- they are
-- hard-coded in the UI (features/documents-hub/saved-views.ts), since
-- they are the same for every company and never need editing; only a
-- user's OWN custom views are real data here.
-- ----------------------------------------------------------------------------
create table documents.saved_views (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references core.companies(id),
  user_id      uuid not null references core.users(id),

  name         text not null,
  filters      jsonb not null default '{}'::jsonb,
  columns      jsonb,

  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index idx_saved_views_user on documents.saved_views (user_id);

grant usage on schema documents to authenticated;
grant select, insert, update, delete on documents.saved_views to authenticated;

alter table documents.saved_views enable row level security;

-- A Saved View is personal -- visible/editable only by the user who
-- created it. No manage_team-style broadening: these are individual
-- workspace preferences, not company data other roles need to see (the
-- 8 real, shared defaults are hard-coded in the UI, not stored here).
create policy saved_views_select on documents.saved_views for select to authenticated using (
  user_id = core.current_user_id()
);
create policy saved_views_insert on documents.saved_views for insert to authenticated with check (
  user_id = core.current_user_id()
  and company_id = core.current_company_id()
);
create policy saved_views_update on documents.saved_views for update to authenticated using (
  user_id = core.current_user_id()
) with check (user_id = core.current_user_id());
create policy saved_views_delete on documents.saved_views for delete to authenticated using (
  user_id = core.current_user_id()
);
