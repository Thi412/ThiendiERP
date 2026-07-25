# CRM Core — Milestone 4 Report: Activities & Tasks

**Status: Complete.** `typecheck` ✅ / `lint` ✅ / `test` 43/43 ✅ / `build` ✅ (27 routes, no new routes this round — Activities is embedded in existing Lead/Opportunity Detail pages and the Dashboard). This is the first milestone built entirely on top of the frozen CRM Core v1.0 baseline.

## Architecture decision, honored exactly

Per the approved decision: one polymorphic model, a dedicated schema, no duplicated per-entity tables. `activities.activities` (a new schema, mirroring `documents` — the Document Checklist Engine's own schema — exactly, not nested under `crm`) uses `owner_type`/`owner_id` with no `CHECK` constraint on `owner_type`, verified identical in shape to `documents.checklist_instances`' own column before writing a line of this migration. This round wires up `lead` and `opportunity`; `student`, `immigration_case`, `employee`, `partner` need zero schema or function changes to adopt it later — the same proof-by-construction the Checklist Engine already delivered when Education adopted it after Immigration with zero engine changes.

## What was built

- **Schema**: `activities.activities` — `activity_type` (call/email/meeting/follow_up/note/task), `subject`, `description`, `due_at`, `status` (pending/completed/cancelled), `assigned_to`, `completed_at`/`completed_by`, `cancelled_reason`. Four-layer RLS identical in shape to `crm.leads`/`crm.opportunities`.
- **Functions**: `create_activity()`, `complete_activity()`, `cancel_activity()`, `reassign_activity()` — every one with an explicit internal permission check, `SELECT ... FOR UPDATE` locking before any status transition (applied proactively from the start, not discovered through a race-condition bug this time), and `core.publish_domain_event()` with `correlation_id`/`actor_id` threaded through.
- **Permissions**: `activities.activity.view`/`.create`/`.complete`/`.reassign`/`.manage_team`, seeded onto the same roles already holding the equivalent `crm.lead.*`/`crm.opportunity.*` permissions.
- **Events**: `ActivityCreated`, `ActivityCompleted`, `ActivityCancelled`, `ActivityReassigned` — same naming convention as every CRM event this phase.
- **One generic UI component set** (`ActivitiesSection`, `CreateActivityForm`, `ActivityRow`) — directly answering `CRM_CORE_REVIEW.md`'s code-duplication finding (#8): rendered verbatim on both Lead Detail and Opportunity Detail via `ownerType`/`ownerId` props, exactly like `ChecklistCard` already does for the Document Checklist Engine. Zero duplicate components were created this round — the third occurrence this codebase's own "two is normal, three is the trigger" rule anticipated arrived, and the response was to build generically, not copy-paste a third time.
- **Dashboard "My Tasks Today" widget**: queries across every `owner_type` at once — a due-today-or-overdue feed that will automatically include any future module's own Activities with no changes to this widget.

## Verification performed (real PostgreSQL, 8 tests, zero bugs found)

1. Create an Activity against a Lead (`owner_type='lead'`) — correct row, correct `ActivityCreated` event with `actor_id`.
2. Create an Activity against an Opportunity (`owner_type='opportunity'`) — the identical function call, only the owner_type string changed — proving the polymorphic design with zero schema/function changes, the core architectural claim this milestone needed to prove.
3. Permission block: a role without `activities.activity.create` is correctly rejected.
4. Complete an Activity — correct state transition, correct `ActivityCompleted` event.
5. Double-complete guard: completing an already-completed Activity is correctly rejected.
6. Reassignment: blocked for a role without `activities.activity.reassign`; succeeds for a manager, with the correct `ActivityReassigned` event.
7. Cross-tenant test: reassigning an Activity to a real user in a real, different company is correctly rejected.
8. Regression: the Checklist Engine (13 instances, untouched), `qualify_lead()`, and `update_opportunity_stage()` all still work after this migration.

No concurrency bug was found this round — `FOR UPDATE` locking was applied proactively to every transition function from the start (the lesson from the Checklist Engine's and Opportunity's own concurrency fixes, applied before writing the code rather than discovered by testing it afterward).

## Reused rather than duplicated

- The RLS four-layer shape, the `FOR UPDATE` concurrency pattern, the `correlation_id`/`actor_id` event contract, and the explicit-permission-check-inside-the-function convention are all reused verbatim from Lead/Opportunity's own Milestone 2/3 functions — no new pattern was invented.
- `core.publish_domain_event()` (built in Milestone 2) is used as-is, with zero changes to Event Infrastructure.
- The UI component set is the first genuinely generic, owner-parameterized component in CRM Core — set up to be the template for any future entity's own Activities integration, not just Lead/Opportunity's.

## Demo data

Activities seeded via the real functions (not raw inserts) against both a real Lead and a real Opportunity: a completed call, a scheduled meeting (later reassigned to a manager), and a deliberately overdue call to prove the Dashboard's "My Tasks Today" widget surfaces overdue items correctly — confirmed live.

## Screenshots

Same limitation as every prior milestone: no browser-automation tool, no running Supabase Auth server in this sandbox. Route protection was re-verified over real HTTP; everything else (the Activities list, the Dashboard widget, the reassignment flow) was verified directly against real PostgreSQL, detailed above.

## Files changed this milestone

- `supabase/migrations/00000000000059_activities_engine.sql`, `00000000000060_activities_functions.sql` — the new schema, table, RLS, functions, permissions.
- `src/types/database.ts` — `activities` schema types.
- `src/features/activities/{types,queries,actions}.ts` — new.
- `src/components/activities/{activities-section,create-activity-form,activity-row}.tsx` — new, generic.
- `src/components/dashboard/my-tasks-card.tsx` — new.
- `src/app/(app)/crm/[id]/page.tsx`, `src/app/(app)/crm/opportunities/[id]/page.tsx`, `src/app/(app)/dashboard/page.tsx` — updated to render the new components.

## What's next

CRM Core's originally-scoped four milestones (Dashboard, Lead Management, Opportunity Management, Activities & Tasks) are now all complete. Per `CRM_IMPLEMENTATION_PLAN.md`'s own explicitly-out-of-scope list, Quotation approval, the full Opportunity Timeline projection, and Contract Lifecycle remain deliberately unstarted — awaiting a decision on whether/when to begin them.
