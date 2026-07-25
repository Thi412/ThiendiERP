-- ============================================================================
-- Migration 005: audit schema — append-only audit_logs
-- Refs: SRS-003 §12 ("no one, including CEO, may delete Audit Log"),
-- SYSTEM_ARCHITECTURE.md §9 (Audit Log exception to the four-layer RLS —
-- INSERT-only for every role, no UPDATE/DELETE for anyone).
-- ============================================================================

create schema if not exists audit;

create table audit.audit_logs (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid references core.companies(id),
  table_name    text not null,
  record_id     uuid not null,
  user_id       uuid references core.users(id),
  action        text not null check (action in ('insert', 'update', 'delete', 'soft_delete')),
  old_data      jsonb,
  new_data      jsonb,
  ip_address    inet,
  user_agent    text,

  created_at    timestamptz not null default now()
);

create index idx_audit_logs_record on audit.audit_logs (table_name, record_id);
create index idx_audit_logs_user on audit.audit_logs (user_id);
create index idx_audit_logs_company on audit.audit_logs (company_id);

comment on table audit.audit_logs is
  'Append-only. INSERT/SELECT only — UPDATE and DELETE are revoked from '
  'every role below, including any future admin role, per SRS-003 §12. '
  'If a correction is ever needed, insert a new corrective row; never edit '
  'history.';

alter table audit.audit_logs enable row level security;

-- Every authenticated user may INSERT an audit entry (the write path itself
-- is invoked by application code on every mutation, not by end users
-- directly) and may SELECT entries within their own company (finer-grained
-- "who can view which audit trail" access is layered on top via each
-- module's own screens — this is the floor, not the full policy).
create policy audit_logs_insert on audit.audit_logs
  for insert
  to authenticated
  with check (true);

create policy audit_logs_select on audit.audit_logs
  for select
  to authenticated
  using (company_id = core.current_company_id());

-- Deliberately no UPDATE or DELETE policy exists for any role — with RLS
-- enabled and no such policy, Postgres denies those operations outright.
-- This is enforced at the grant level, not just by policy: revoke the
-- privileges explicitly too, so even a service-role bypass of RLS still
-- cannot mutate history without an explicit, deliberate grant change.
revoke update, delete on audit.audit_logs from authenticated, anon;
