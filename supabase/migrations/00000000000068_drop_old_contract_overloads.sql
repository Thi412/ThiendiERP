-- ============================================================================
-- Migration 068: drop the old, now-dead overloads left behind by migration
-- 067's CREATE OR REPLACE calls -- same lesson as migration 066 for
-- Quotation, applied proactively this time (checked pg_proc immediately
-- after applying 067, before considering it done).
-- ============================================================================

drop function if exists crm.submit_contract_for_approval(uuid);
drop function if exists crm.approve_contract(uuid);
drop function if exists crm.send_contract(uuid);
