# CRM Core — Milestone 5 Report: Timeline Projection Engine

**Status: Complete.** `typecheck` ✅ / `lint` ✅ / `test` 43/43 ✅ / `build` ✅ (27 routes, no new routes — Timeline is embedded in existing Lead/Opportunity Detail pages). Four phases delivered in this milestone: Phase 1 (architecture review), Phase 2 (design, `TIMELINE_ARCHITECTURE.md`), an approved security patch, and Phase 3 (implementation).

## Phase 1 finding, accepted and fixed: the branch-scoping security bug

Live testing during the architecture review found that `core.domain_events`'s RLS `SELECT` policy checked only `company_id`, never branch — a pre-existing gap (not introduced by this milestone) that became directly relevant once "branch aware" became an explicit Timeline requirement. Reproduced with a genuinely isolated test user (a new branch, no `manage_team`): correctly blocked from seeing a Lead via `crm.leads`' own RLS, but able to read that Lead's raw events directly from `core.domain_events` by `aggregate_id`.

**Approved and fixed in four migrations (061-064):**
- `core.domain_events` gains a nullable `branch_id` column (existing rows stay `NULL` — never rewritten, per the immutability requirement already established for `correlation_id`/`actor_id`).
- The `SELECT` policy now requires branch match, OR `NULL` (pre-patch legacy rows), OR `current_cross_branch_visible()`.
- `core.publish_domain_event()` gains a **required** `p_branch_id` parameter — no default, so a future publisher cannot silently reintroduce this gap.
- **Every publisher in the codebase updated**: all six `crm.*` functions already using `publish_domain_event()`, all four `activities.*` functions, and — critically — the four *older* publishers that predated `publish_domain_event()` and used a raw inline `INSERT` (`crm.qualify_lead()`, `crm.mark_contract_signed()`, `documents.verify_checklist_item()`, `core.assign_user_role()`). The Checklist Engine's `verify_checklist_item()` was touched only for this explicitly-approved critical fix, consistent with its freeze policy's own stated exception.

**Verified live**: the original exploit is blocked for new events; a positive control (same-branch user, and a `cross_branch_visible` CEO) can both still see the event; pre-patch legacy events (`branch_id IS NULL`) remain visible company-wide as designed; a full regression pass (`qualify_lead`, `update_opportunity_stage`, `create_lead`, Activities create+complete, `mark_opportunity_won`) confirms every publisher still works and every new event correctly carries `branch_id`.

## Phase 2: architecture decision

`docs/timeline-engine/TIMELINE_ARCHITECTURE.md` — **Option A (read directly from `core.domain_events`)**, not a dedicated projection table. Already-proven pattern (the two components this milestone replaces), zero Event Bus redesign, no dual-write consistency risk, and the existing `(aggregate_id, sequence_number)` index already supports the access pattern perfectly. Full tradeoffs, data flow, indexing, filtering, pagination, performance, replay strategy (there is none needed — a direct consequence of Option A), and extensibility are documented there.

## Phase 3: implementation

- `features/timeline/{types,queries,actions,event-registry}.ts` — `getTimeline(aggregateType, aggregateId, beforeSequence?)`, cursor-paginated by `sequence_number` (never `OFFSET`), returning up to 20 entries plus a `nextCursor`. `event-registry.ts` maps `event_name` to an icon/title/description renderer, with a generic fallback (`humanizeEventName()`) for any unregistered event — handling both naming conventions found in real data (`PascalCase` and `dotted.lowercase`).
- **One generic UI component**, `<TimelineSection aggregateType aggregateId initialEntries initialCursor actorNames />` — displays icon, title, description, timestamp, actor (resolved via an optional name lookup, never a join inside the Timeline query itself), and raw metadata (an expandable "Details" section per entry).
- **`LeadActivityTimeline` and `OpportunityStageHistory` — both removed.** They were narrower, single-purpose prototypes of exactly what this engine generalizes; Lead and Opportunity are now its first two real consumers, replacing their own bespoke components rather than coexisting alongside a third, separate implementation. `getLeadActivityHistory()`/`getOpportunityStageHistory()` (and their now-unused types) were removed from `features/crm/queries.ts` for the same reason.

## Verification performed (real PostgreSQL)

- **Ordering**: a real 3-event Opportunity confirms `sequence_number DESC` ordering (newest first).
- **Pagination**: simulated the exact cursor query with `LIMIT 2` then a follow-up page using the prior page's oldest `sequence_number` as the cursor — the second page correctly returns the one remaining, older event, with no gap or duplicate.
- **`correlation_id`/`actor_id`**: confirmed present on every event in the test aggregate.
- **Company/branch isolation**: covered by the security patch's own verification (above) — the Timeline read uses the identical RLS policy, so no separate test was needed to prove the same guarantee twice.
- **Replay**: not applicable by design (Option A) — there is no separate Timeline state that could desynchronize from `core.domain_events` to replay into.
- **Route protection**: `/crm/[id]`, `/crm/opportunities/[id]`, `/dashboard` all correctly redirect unauthenticated requests to `/login`.
- **Regression**: Checklist Engine (still 13 instances, untouched except the one approved security-fix line), Activities Engine, Lead/Opportunity CRUD and stage transitions, and the Dashboard all confirmed working after the full migration series.

## Files changed this milestone

- `supabase/migrations/00000000000061` through `00000000000064` — the security patch series.
- `docs/timeline-engine/TIMELINE_ARCHITECTURE.md` — Phase 2 design document.
- `src/types/database.ts` — `branch_id` on `domain_events`.
- `src/features/timeline/{types,queries,actions,event-registry}.ts` — new.
- `src/components/timeline/timeline-section.tsx` — new, generic.
- `src/app/(app)/crm/[id]/page.tsx`, `src/app/(app)/crm/opportunities/[id]/page.tsx` — updated to use `TimelineSection`.
- `src/components/crm/lead-activity-timeline.tsx`, `opportunity-stage-history.tsx` — removed.
- `src/features/crm/queries.ts` — `getLeadActivityHistory()`/`getOpportunityStageHistory()` removed.

## What's next

Per instruction, stopping after the Timeline Engine. Quotation approval, the Contract Lifecycle, and any further modules (Student, Immigration Case, Employee, Partner, Finance) adopting the Timeline are all deliberately unstarted, awaiting a decision.
