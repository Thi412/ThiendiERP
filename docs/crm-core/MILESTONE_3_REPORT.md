# CRM Core — Milestone 3 Report: Opportunity Management

**Status: Complete.** `typecheck` ✅ / `lint` ✅ / `test` 43/43 ✅ / `build` ✅ (27 routes). No schema changes, no new migrations, no Event Infrastructure or Checklist Engine changes this round — this was the TypeScript/UI-only follow-up to the already-approved database layer.

## What was built

### 1. Opportunity Detail — completed
- **Overview card**: expected value, probability, assigned consultant (resolved by name via `getAssignableUsers()`), linked Lead (link back), expected close date (editable), notes (editable).
- **Linked Student (if available)**: already existed from the Education integration round — confirmed still present and working, not duplicated.
- **Stage History**: reads `core.domain_events` filtered to the Opportunity's own `aggregate_id` — shows `OpportunityCreated` (pre-existing, from `qualify_lead()`), `OpportunityStageChanged`, `OpportunityWon`/`OpportunityLost`. Same scoped-history pattern as Lead's Activity History (Milestone 2), not the full Timeline projection.
- **Reassignment**: manager-only control (`crm.opportunity.reassign`), same shape as Lead's.
- AI Copilot panel: unchanged, still a structural stub, as instructed.

### 2. Opportunity List — new page (`/crm/opportunities`)
- **Search** (name, `ilike`), **filter** (status), **sort** (created date, name, value), **pagination** — all URL-driven, mirroring the Lead List exactly.
- **Table view** (default) and **read-only Kanban view** (toggle) — the Kanban view is purely a stage-grouped visual; the only interactive stage-move control remains the existing `/crm/pipeline` board, which this milestone did not touch.
- Both pages now cross-link (`/crm/pipeline` ↔ `/crm/opportunities`).

## Verification performed (real PostgreSQL and real HTTP)

- **Route protection**: `/crm/opportunities`, with `?view=kanban` and with `?q=...&status=...`, all correctly redirect unauthenticated requests to `/login`.
- **Search/filter/sort**: verified against real seeded data — searching by name, filtering by `proposal` status, and sorting by `estimated_value` all returned correct rows directly against Postgres.
- **Stage History read**: confirmed a real Opportunity's full event sequence (`OpportunityCreated` -> `OpportunityStageChanged` x2) reads back in the correct order via the same query the UI uses.
- **Regression**: this milestone's database layer (approved last round) was re-confirmed still intact — no schema drift, no function signature changes beyond what was already approved.

## Reused rather than duplicated

Per this round's explicit rule, nothing here reinvents Milestone 2's patterns:
- `Pagination` component — used as-is, zero changes.
- `LeadListFilterBar`'s URL-param-driven design — copied in shape for `OpportunityListFilterBar`, not abstracted into a shared generic component this round (two occurrences is still normal, appropriately-sized duplication, per this codebase's own established abstraction-timing standard — see the Checklist Engine round's abstraction assessment for the precedent).
- `getLeadActivityHistory()`'s "narrow, single-aggregate `core.domain_events` read" shape — copied exactly for `getOpportunityStageHistory()`.
- `getAssignableUsers()` (Milestone 2) — reused directly, not reimplemented.
- `getStudentForOpportunity()` (Education integration round) — reused as-is on Opportunity Detail; confirmed still correct, not touched.

## Demo data

The existing seeded Opportunities from Milestones 1-3's own verification work (spanning Open/Proposal/Negotiation/Won/Lost stages, several with real stage-history event chains from the concurrency tests) already populate both the new List page and Detail page meaningfully — no additional seeding was needed beyond what verification already produced.

## Screenshots

**Still not available**, same limitation as Milestones 1 and 2: no browser-automation tool, no running Supabase Auth server in this sandbox. What was verified over real HTTP is route protection (above); everything else — the actual rendered data, search/filter/sort results, stage history ordering — was verified directly against real PostgreSQL, not a rendered screenshot. Happy to produce a detailed textual/ASCII walkthrough of any specific screen if useful, or this can be reviewed live via `pnpm dev` against a real Supabase project.

## Files changed this milestone

- `src/types/database.ts` — new Opportunity columns, updated function signatures.
- `src/features/crm/types.ts` — `expectedCloseDate`, `notes` on `Opportunity`.
- `src/features/crm/queries.ts` — `getOpportunitiesList()`, `getOpportunityStageHistory()`, updated `toOpportunity()`/selects.
- `src/features/crm/actions.ts` — `reassignOpportunity()`, `updateOpportunityMeta()`, `correlation_id` threaded through the three existing stage-transition actions.
- `src/components/crm/opportunity-{stage-history,reassign-form,meta-editors,list-filter-bar,list-table,kanban-readonly}.tsx`, `view-toggle.tsx` — all new.
- `src/app/(app)/crm/opportunities/page.tsx` — new List page.
- `src/app/(app)/crm/opportunities/[id]/page.tsx`, `src/app/(app)/crm/pipeline/page.tsx` — updated.

## Awaiting approval

Not starting Activities, Timeline, Quotation approval, or Contract Lifecycle, per instruction. Awaiting review before any further work.
