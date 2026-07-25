# CRM Core — Milestone 2 Report: Lead Management

**Status: Complete.** `typecheck` ✅ / `lint` ✅ / `test` 43/43 ✅ / `build` ✅ (26 routes). Stopping here per instruction — awaiting approval before Milestone 3.

## What was built

### 1. Lead Reassignment
- `crm.reassign_lead(p_lead_id, p_new_assigned_to, p_correlation_id)` — explicit `crm.lead.reassign` permission check (new, manager-level only), writes an `audit.audit_logs` entry (old/new `assigned_to`), publishes `LeadReassigned` via `core.publish_domain_event()` with both `actor_id` and `correlation_id` — the caller can pass a `correlation_id` through explicitly (the Server Action generates a fresh one per reassignment) or let it default.
- Guards: rejects reassigning to the same user (no-op), rejects a target user outside the Lead's own company (cross-tenant protection, tested with a real user in a real second company).
- UI: `LeadReassignForm`, manager-only, rendered on Lead Detail.

### 2. Lead Detail
- Assigned consultant now shown by name/email (not just an ID).
- **Tags**: new `tags text[]` column, add/remove UI (`LeadTagsEditor`).
- **Next follow-up**: new `next_follow_up_at` column, datetime editor (`LeadFollowUpEditor`).
- **Activity history**: reads `core.domain_events` filtered to the Lead's own `aggregate_id` (`LeadActivityTimeline`) — shows `LeadCreated`, `LeadReassigned`, `LeadQualified` in order. This is a scoped, single-Lead history, not the full Opportunity Timeline projection (still paused per the approved plan).
- AI Copilot panel: unchanged, still a structural stub, as instructed.

### 3. Lead List
- **Search** (name/phone/email, `ilike`), **filters** (status, source), **sort** (created date, name, status), **pagination** (20/page) — all URL-driven (`searchParams`), so the list stays a real server-rendered, shareable/bookmarkable page.
- **Bulk selection** — checkboxes, a "N selected" indicator, no bulk action wired yet (explicitly UI-only per this milestone's scope).

## Two real bugs found and fixed during verification

1. **Cross-tenant reassignment** — not actually found this round (correctly blocked on the first try) — but verified live with a real second company and a real user in it, not a synthetic test.
2. **Critical, pre-existing Event Infrastructure defect**: `core.domain_events` never had a `SELECT` policy for `authenticated`. Every sequence-number computation (`SELECT MAX(sequence_number)...`) used by *every* event publisher in this codebase — `crm.qualify_lead()` included — silently saw zero rows under RLS and always computed `1`, regardless of how many prior events existed for an aggregate. This was invisible for the codebase's entire history because no aggregate had ever received a second event from an `authenticated`-context publisher — until this milestone's `LeadCreated` + `LeadReassigned` made that happen for the first time, immediately surfacing a `duplicate key` constraint violation that would ALSO have hit `qualify_lead()` itself. Fixed with a company-scoped `SELECT` policy (migration `00000000000057`) — justified as the "critical bug" exception to the Event Infrastructure freeze. Re-verified end-to-end afterward, including the pre-existing `qualify_lead()` regression.

## Verification performed (real PostgreSQL, not simulated)

- Permission test: a Sales Consultant without `crm.lead.reassign` is blocked.
- Successful reassignment: correct new `assigned_to`, correct audit log entry, correct `LeadReassigned` event with the exact `correlation_id` passed in and the correct `actor_id`.
- No-op guard: reassigning to the already-assigned user is rejected.
- **Cross-tenant test**: a real user in a real, separate company is correctly rejected as a reassignment target.
- **Regression tests**: `crm.qualify_lead()` (unrelated, pre-existing function) still works after the Event Infrastructure fix; the Checklist Engine (frozen) is untouched and still has all 13 existing checklist instances intact.
- Search/filter/sort/pagination verified against real seeded data (search for "Mai" correctly finds one Lead; filter by `contacted` status correctly finds one Lead; sort by name and pagination both return correct rows and counts).
- Route protection re-confirmed for `/crm`, `/crm/new`, and `/crm` with query parameters (all correctly redirect unauthenticated requests to `/login`).

## Demo data

Seeded via the real `crm.create_lead()`/`crm.qualify_lead()`/quotation/contract functions (not raw inserts): 5 Leads spanning New/Contacted/Consultation/Qualified statuses, one Opportunity in "Proposal" with a sent Quotation, one Opportunity carried through to a signed Contract (`CT-2026-930142`), plus a dedicated "Reassign Test Lead" demonstrating the full reassignment flow with a real audit log entry and event.

## Screenshots

**Not available.** This sandbox has no browser-automation/screenshot tool, and no real Supabase Auth server running (only raw PostgreSQL) — so there is no way to authenticate through the actual running app over HTTP and capture what renders. What *was* verified over real HTTP: route protection (unauthenticated requests correctly redirect to `/login`) for every new/changed route, including with query parameters. Everything else — the actual data shown, the Lead List's search/filter/sort/pagination results, the reassignment flow's outcome — was verified directly against real PostgreSQL, as detailed above, not via a rendered screenshot. If a visual walkthrough is needed, the closest available options are: run `pnpm dev` locally against a real Supabase project, or ask for a detailed textual/ASCII description of any specific screen.

## Files changed this milestone

- `supabase/migrations/00000000000056_lead_management_completeness.sql` — tags/next_follow_up_at columns, `crm.lead.reassign` permission, `crm.create_lead()`, `crm.reassign_lead()`.
- `supabase/migrations/00000000000057_domain_events_select_policy_fix.sql` — the critical Event Infrastructure fix.
- `src/features/crm/{actions,queries,types}.ts` — `reassignLead`, `updateLeadMeta`, `getAssignableUsers`, `getLeadActivityHistory`, `getLeads` rewritten for search/filter/sort/pagination.
- `src/components/crm/lead-reassign-form.tsx`, `lead-meta-editors.tsx`, `lead-activity-timeline.tsx`, `lead-list-filter-bar.tsx`, `lead-list-table.tsx`, `pagination.tsx` — all new.
- `src/app/(app)/crm/page.tsx`, `src/app/(app)/crm/[id]/page.tsx` — rewritten.
- `src/types/database.ts` — new columns/functions typed.

## Awaiting approval for Milestone 3 (Opportunity Management + Domain Events)
