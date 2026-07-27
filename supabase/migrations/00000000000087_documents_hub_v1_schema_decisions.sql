-- ============================================================================
-- Migration 087: Documents Hub v1 -- schema per the confirmed architecture
-- decisions (see docs/documents-hub/ADR-001-document-instance-architecture.md
-- for the Option A rationale and the v2 roadmap note).
--
-- Tags: stays text[] (Option A confirmed) -- add a GIN index so
-- containment filtering (tags @> ARRAY[...]) is fast at scale; no
-- separate tag-taxonomy table until there's a real need to manage tags
-- centrally (autocomplete alone doesn't require one -- see below).
--
-- AI-prep and OCR-prep: additive placeholder columns, exactly as already
-- agreed -- none of these are populated by any real pipeline yet.
--
-- Saved Views: enriched with icon/color/is_system/is_default/
-- display_order/shared, per the confirmed decision.
-- ============================================================================

create index idx_uploaded_files_tags on documents.uploaded_files using gin (tags);

alter table documents.uploaded_files add column embedding_status text not null default 'not_started'
  check (embedding_status in ('not_started', 'processing', 'completed', 'failed'));
alter table documents.uploaded_files add column summary text;
alter table documents.uploaded_files add column keywords text[] not null default '{}';
alter table documents.uploaded_files add column language text;

alter table documents.uploaded_files add column ocr_provider text;
alter table documents.uploaded_files add column ocr_version text;
alter table documents.uploaded_files add column ocr_confidence numeric(4,3) check (ocr_confidence >= 0 and ocr_confidence <= 1);
alter table documents.uploaded_files add column ocr_text text;

comment on column documents.uploaded_files.embedding_status is
  'Placeholder for a future AI/RAG indexing pipeline -- always not_started '
  'until that pipeline exists. Distinct from ai_indexed (migration 085), '
  'which will become the simple "is this searchable via AI" flag once a '
  'pipeline exists; embedding_status tracks the pipeline''s own progress.';
comment on column documents.uploaded_files.ocr_text is
  'Placeholder for a future OCR pipeline -- always NULL until a real OCR '
  'integration is wired up. Never populated by this migration.';

alter table documents.saved_views add column icon text;
alter table documents.saved_views add column color text;
alter table documents.saved_views add column is_system boolean not null default false;
alter table documents.saved_views add column is_default boolean not null default false;
alter table documents.saved_views add column display_order int not null default 0;
alter table documents.saved_views add column shared boolean not null default false;

comment on column documents.saved_views.is_system is
  'Reserved for future company-wide Saved Views an admin curates for '
  'everyone -- the current 8 defaults (brief) remain hard-coded in the UI '
  '(features/documents-hub/saved-views.ts), not rows here, since they are '
  'identical for every company. is_system distinguishes a future '
  'admin-curated shared view from a user''s own personal one.';
comment on column documents.saved_views.shared is
  'When true, visible to the user''s whole branch/company, not just '
  'themselves. RLS (migration 085) still only allows a user to SELECT '
  'their own rows in v1 -- broadening the select policy to also allow '
  'shared=true rows is a follow-up once a real "share this view" action '
  'exists in the UI, not implied by this column alone.';
