-- ============================================================================
-- Migration 042: documents schema — the Document Checklist Engine (SRS-026).
--
-- Generic, metadata-driven, shared across every module (Education,
-- Immigration, HR, Finance, Partnership) via a polymorphic owner_type/
-- owner_id pair — the exact pattern SRS-004's original amendment (§18)
-- and SRS-025 already committed to for documents in general
-- (PROJECT_DOCUMENTATION.md §6: Document Management is a shared Core
-- service every module calls into, never a peer module reacting to events
-- of its own). This supersedes core.files (migration 003's thin
-- placeholder), which is left in place but deprecated — nothing new should
-- write to it.
--
-- Design (Templates -> Instances -> Items -> Uploaded Files):
--   checklist_templates       — reusable definitions, filtered by module +
--                                a `criteria` jsonb (country, program_type,
--                                visa_type, etc.) — this jsonb match IS the
--                                "Rule Engine" for template selection
--                                (SRS-026's rule-engine requirement),
--                                config-driven, not code-driven.
--   checklist_template_items  — the required/optional document lines a
--                                template defines.
--   checklist_instances       — one per Case/Enrollment/etc. (owner_type +
--                                owner_id), created automatically by
--                                documents.create_checklist_instance()
--                                (migration 044) when the owning module's
--                                record is created.
--   checklist_instance_items  — copied from template items at instance
--                                creation time (so editing a template later
--                                never silently changes an in-progress
--                                checklist) — this is the same "copy, don't
--                                reference" principle already used for
--                                Quotation/Contract line items.
--   uploaded_files            — versioned uploads against one instance
--                                item; a new upload is a NEW row (version
--                                + 1), never an overwrite, matching every
--                                other "never overwrite" rule in this
--                                codebase (Quotations, Contracts).
-- ============================================================================

create schema if not exists documents;

create table documents.checklist_templates (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references core.companies(id),

  module        text not null check (module in ('education', 'immigration', 'hr', 'finance', 'partnership')),
  name          text not null,
  description   text,

  -- The template-matching "rule engine" — a template applies when its
  -- criteria is a jsonb subset of the case/enrollment's own context
  -- (documents.create_checklist_instance(), migration 044, uses the `@>`
  -- containment operator). Example: {"country": "Canada", "program_type":
  -- "study_permit"}. An empty object matches everything in its module —
  -- useful as a fallback/default template.
  criteria      jsonb not null default '{}'::jsonb,

  is_active     boolean not null default true,

  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid references core.users(id),
  updated_by    uuid references core.users(id),
  deleted_at    timestamptz,
  deleted_by    uuid references core.users(id)
);

comment on table documents.checklist_templates is
  'SRS-026. Dynamic configuration without code changes: adding a new '
  'country/program template, or changing which documents it requires, is a '
  'data change here — never a migration, never a deploy.';

create index idx_checklist_templates_module on documents.checklist_templates (module) where deleted_at is null and is_active;
create index idx_checklist_templates_criteria on documents.checklist_templates using gin (criteria);

create table documents.checklist_template_items (
  id              uuid primary key default gen_random_uuid(),
  template_id     uuid not null references documents.checklist_templates(id) on delete cascade,

  label           text not null,
  description     text,
  document_type   text,  -- free-text hint (e.g. "Passport", "Bank Statement") — used by the AI verification prompt (migration 045's seeded prompt) to judge plausibility
  is_required     boolean not null default true,
  sort_order      int not null default 0,
  due_in_days     int,   -- e.g. 14 -> instance item's due_date = instance creation + 14 days; null = no deadline

  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index idx_checklist_template_items_template on documents.checklist_template_items (template_id);

create table documents.checklist_instances (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references core.companies(id),
  branch_id     uuid not null references core.branches(id),

  module        text not null check (module in ('education', 'immigration', 'hr', 'finance', 'partnership')),
  owner_type    text not null,   -- e.g. 'immigration_case', 'education_enrollment' — polymorphic, never a cross-schema FK (PROJECT_DOCUMENTATION.md §6)
  owner_id      uuid not null,

  template_id   uuid references documents.checklist_templates(id),  -- nullable: the template could later be deleted; the instance's own items are already copied, so this is just provenance
  status        text not null default 'in_progress' check (status in ('in_progress', 'completed', 'cancelled')),

  -- Who deadline reminders (migration 044's send_overdue_reminders())
  -- notify — passed in by the owning module at creation time (e.g. the
  -- Immigration Case's own assigned_to), since this schema has no way to
  -- generically know "who owns this Case" otherwise (no cross-schema FK,
  -- per PROJECT_DOCUMENTATION.md §6).
  assigned_to   uuid references core.users(id),

  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  unique (owner_type, owner_id)  -- exactly one checklist instance per owner, matching every other "one X per Y" rule already established (Contract per Opportunity, Invoice per Contract)
);

create index idx_checklist_instances_owner on documents.checklist_instances (owner_type, owner_id);
create index idx_checklist_instances_company_branch on documents.checklist_instances (company_id, branch_id);
create index idx_checklist_instances_status on documents.checklist_instances (status);

create table documents.checklist_instance_items (
  id                  uuid primary key default gen_random_uuid(),
  checklist_instance_id uuid not null references documents.checklist_instances(id) on delete cascade,
  template_item_id    uuid references documents.checklist_template_items(id),  -- provenance only, per the "copy don't reference" note above

  label               text not null,
  description         text,
  document_type       text,
  is_required         boolean not null default true,
  sort_order          int not null default 0,

  -- Progress tracking (SRS-026): Pending -> Uploaded -> Verified, or
  -- Rejected (a human, or the AI's flag, can send it back to Pending).
  status              text not null default 'pending' check (status in ('pending', 'uploaded', 'verified', 'rejected')),
  rejected_reason     text,

  due_date            date,  -- computed at instance-creation time from the template item's due_in_days

  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index idx_checklist_instance_items_instance on documents.checklist_instance_items (checklist_instance_id);
create index idx_checklist_instance_items_status on documents.checklist_instance_items (status);
create index idx_checklist_instance_items_due_date on documents.checklist_instance_items (due_date) where status in ('pending', 'rejected');

create table documents.uploaded_files (
  id                        uuid primary key default gen_random_uuid(),
  checklist_instance_item_id uuid not null references documents.checklist_instance_items(id) on delete cascade,

  version                   int not null,
  bucket                    text not null default 'documents',
  storage_path              text not null,
  original_filename         text,
  mime_type                 text,
  size_bytes                bigint,

  -- AI document verification (SRS-026) — via the AI Gateway (SRS-019),
  -- never a direct provider call. 'pending' until a verification job
  -- completes; a human always retains the final say (the instance item's
  -- own `status` above is set by a human action, not automatically flipped
  -- to 'verified' just because the AI said so — SRS-001 §8's "AI suggests,
  -- humans decide" principle applies here too).
  ai_verification_status    text not null default 'pending' check (
                              ai_verification_status in ('pending', 'looks_correct', 'flagged', 'not_applicable')
                            ),
  ai_verification_notes     text,

  uploaded_by               uuid references core.users(id),
  uploaded_at                timestamptz not null default now(),
  deleted_at                timestamptz,

  unique (checklist_instance_item_id, version)
);

create index idx_uploaded_files_item on documents.uploaded_files (checklist_instance_item_id) where deleted_at is null;

comment on table documents.uploaded_files is
  'Versioned — a re-upload is a new row (version + 1), never an overwrite, '
  'matching Quotation/Contract''s identical "never overwrite" rule. The '
  'CURRENT version for an item is simply the max(version) row.';
