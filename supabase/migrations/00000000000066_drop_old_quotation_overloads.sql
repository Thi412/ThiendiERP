-- ============================================================================
-- Migration 066: drop the old, now-dead function overloads left behind by
-- migration 065's CREATE OR REPLACE calls -- adding p_correlation_id as a
-- new parameter creates a new overload rather than replacing the prior
-- signature (the same lesson already documented in
-- docs/checklist-engine/API_CONTRACT.md rule 6). Caught immediately by
-- checking pg_proc after applying 065, before this became a live issue.
-- ============================================================================

drop function if exists crm.send_quotation(uuid);
drop function if exists crm.accept_quotation(uuid);
drop function if exists crm.reject_quotation(uuid, text);
