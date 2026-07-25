-- ============================================================================
-- Migration 028: grant service_role access to custom schemas.
--
-- SAME LESSON AS MIGRATION 011, discovered again: custom schemas are not
-- automatically exposed to every Supabase-managed role. Migration 026's
-- finance.handle_contract_signed() only needed an EXECUTE grant to
-- service_role because its own internal table access runs under SECURITY
-- DEFINER (as the function owner, not the caller) — but the Event Bus
-- dispatcher (supabase/functions/event-dispatcher/index.ts) ALSO runs its
-- own DIRECT queries against core.domain_events, crm.contracts, etc.
-- (reading the event, looking up the contract) as the service_role role
-- itself, not through a SECURITY DEFINER function. Those direct queries
-- need real schema/table grants, exactly like `authenticated` does —
-- caught here by testing the dispatcher's exact call pattern against real
-- Postgres, the same way migration 011's gap was caught.
--
-- service_role already has the `bypassrls` role attribute (set when the
-- role is created — see the local dev auth stub, or Supabase's own
-- platform provisioning), so RLS itself is not a concern for this role;
-- these are GRANT-level privileges, the other half of the access-control
-- model (same distinction migration 011's comment already explains).
-- ============================================================================

grant usage on schema core, crm, finance, ai, audit to service_role;

grant select, insert, update on all tables in schema core to service_role;
grant select, insert, update on all tables in schema crm to service_role;
grant select, insert, update on all tables in schema finance to service_role;
grant select, insert, update on all tables in schema ai to service_role;
grant select, insert on all tables in schema audit to service_role;

alter default privileges in schema core grant select, insert, update on tables to service_role;
alter default privileges in schema crm grant select, insert, update on tables to service_role;
alter default privileges in schema finance grant select, insert, update on tables to service_role;
alter default privileges in schema ai grant select, insert, update on tables to service_role;
alter default privileges in schema audit grant select, insert on tables to service_role;
