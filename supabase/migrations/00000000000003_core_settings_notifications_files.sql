-- ============================================================================
-- Migration 003: core.settings, core.notifications, core.files
-- Refs: SRS-024 (Settings — Phase 1 builds only the minimal slice per the
-- Phase 1 Implementation Plan, Workstream I), SRS-002 §3.3 (Notification
-- Service), SRS-025 (Document Management — this table is a THIN PLACEHOLDER
-- until SRS-025's own phase; do not build the full documents.* schema here).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- core.settings
-- Minimal key-value configuration store (Workstream I). Full multi-domain
-- Settings screens (SRS-024 §3) are a later-phase build; this table exists
-- only to unblock RBAC (cross_branch_visible is on core.roles directly,
-- not here) and the AI Gateway routing config (Workstream G).
-- ----------------------------------------------------------------------------
create table core.settings (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references core.companies(id),
  key          text not null,
  value        jsonb not null,
  description  text,

  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  created_by   uuid references core.users(id),
  updated_by   uuid references core.users(id),

  unique (company_id, key)
);

comment on table core.settings is
  'Minimal Phase 1 configuration store (Workstream I). Superseded by the '
  'full SRS-024 Settings module''s dedicated per-domain tables in a later '
  'phase — do not add new configuration domains here without checking '
  'SRS-024 §3 first.';

-- ----------------------------------------------------------------------------
-- core.notifications
-- Single fan-out point — SRS-002 §3.3: "no module sends notifications
-- directly." Every module calls this table's owning service, never a raw
-- email/SMS API itself.
-- ----------------------------------------------------------------------------
create table core.notifications (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references core.companies(id),
  user_id      uuid references core.users(id),
  title        text not null,
  body         text,
  channel      text not null check (channel in ('email', 'sms', 'whatsapp', 'zalo', 'push', 'in_app')),
  status       text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'read')),
  sent_at      timestamptz,
  read_at      timestamptz,

  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index idx_notifications_user_id on core.notifications (user_id, status);

-- ----------------------------------------------------------------------------
-- core.files
-- THIN PLACEHOLDER for the polymorphic documents table decided in the SRS-004
-- amendment (§18) — full Document Management (OCR, versioning, templates,
-- e-signature status) is SRS-025's own phase (Roadmap Phase 9). This table
-- only covers the minimum needed by Phase 1 (e.g., avatar uploads).
-- ----------------------------------------------------------------------------
create table core.files (
  id                uuid primary key default gen_random_uuid(),
  company_id        uuid not null references core.companies(id),
  owner_type        text not null,   -- e.g. 'user_avatar' in Phase 1; more owner_types arrive with SRS-025
  owner_id          uuid not null,
  bucket            text not null,
  storage_path      text not null,
  original_filename text,
  mime_type         text,
  size_bytes        bigint,
  uploaded_by       uuid references core.users(id),

  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  deleted_by        uuid references core.users(id)
);

create index idx_files_owner on core.files (owner_type, owner_id) where deleted_at is null;

comment on table core.files is
  'THIN PLACEHOLDER ONLY. When SRS-025 (Document Management) is implemented '
  '(Roadmap Phase 9), this table is superseded by documents.* — do not build '
  'OCR, versioning, or template features on top of this table; wait for '
  'SRS-025''s own schema.';
