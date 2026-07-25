-- ============================================================================
-- Migration 011: schema + table-level GRANTs for custom schemas.
--
-- IMPORTANT FINDING FROM LOCAL VERIFICATION (Phase 1 Implementation Plan,
-- Workstream B/D): Supabase automatically grants USAGE and table privileges
-- to `anon`/`authenticated`/`service_role` for the DEFAULT `public` schema
-- only. Custom schemas (core, ai, audit — SYSTEM_ARCHITECTURE.md §6.3) are
-- NOT automatically exposed that way; without this migration, every RLS
-- policy written in migrations 006/008 is unreachable — Postgres denies the
-- query at the schema/table-grant level before RLS is even evaluated,
-- which is exactly what local testing surfaced ("permission denied for
-- schema core").
--
-- GRANT is the coarse-grained "can this role attempt this kind of
-- operation on this table at all" layer; RLS policies (migrations 006, 008)
-- remain the fine-grained "which rows" layer. Both are required together —
-- this is not a workaround, it's the other half of the access-control model
-- that was implicitly assumed already but never actually wired up.
--
-- Deliberately NOT granted to `anon`: every table in these three schemas
-- requires authentication by design (no anonymous read path exists
-- anywhere in Thiên Di OS), so `anon` gets nothing here.
-- ============================================================================

grant usage on schema core to authenticated;
grant usage on schema ai to authenticated;
grant usage on schema audit to authenticated;

-- core schema — SELECT/INSERT/UPDATE only, never DELETE (soft-delete-only
-- principle, DATABASE_GUIDELINES.md §5). RLS policies from migration 008
-- still determine which specific rows/operations actually succeed.
grant select, insert, update on all tables in schema core to authenticated;

-- ai schema — same pattern.
grant select, insert, update on all tables in schema ai to authenticated;

-- audit schema — SELECT/INSERT only. UPDATE/DELETE were already explicitly
-- revoked in migration 006 for the append-only guarantee; re-affirm that
-- exclusion here for clarity even though migration 006 already covers it.
grant select, insert on all tables in schema audit to authenticated;
revoke update, delete on all tables in schema audit from authenticated;

-- Ensure any table created in these schemas in the future automatically
-- inherits the same baseline grant, so this class of bug (a new module
-- table silently unreachable because someone forgot the GRANT) can't
-- recur — each module's own phase can still tighten further per-table.
alter default privileges in schema core grant select, insert, update on tables to authenticated;
alter default privileges in schema ai grant select, insert, update on tables to authenticated;
alter default privileges in schema audit grant select, insert on tables to authenticated;
