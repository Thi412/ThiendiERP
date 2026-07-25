# CRM Core — Implementation Plan

Companion to `CRM_GAP_ANALYSIS.md`. Each milestone below is independently
buildable, testable (against real Postgres, following this codebase's
established verification standard), and deployable — none require a
later milestone to be usable on its own, and each leaves the system in a
fully working state if work stops after it.

**Standing rules for every milestone** (carried over from the rest of this
codebase, restated here since this phase explicitly requires "no
shortcuts"):
- Every new Postgres function gets an explicit internal permission check,
  not just an RLS floor (the lesson from three separate real bugs earlier
  in this build sequence).
- Every new `SECURITY DEFINER` function's grants get audited against
  `docs/checklist-engine/API_CONTRACT.md`'s rule 7 pattern (self-validate,
  or restrict to `service_role`) in the same migration that creates it.
- Every migration gets verified against real PostgreSQL before being
  considered done — not just typechecked.
- Every new table follows the existing four-layer RLS strategy
  (`PROJECT_DOCUMENTATION.md` section 9) and the existing soft-delete
  convention.
- The Document Checklist Engine is frozen — nothing here modifies
  `documents.*`. Where a milestone benefits from it (see Milestone 5's
  reuse of its owner-polymorphism pattern), it is *called or imitated*,
  never changed.

---

## Milestone 0 — Decisions needed before Milestone 1 starts

Two open questions from the Gap Analysis need an answer before code
begins, because they affect schema shape:

1. **Opportunity Timeline (priority 7): event-sourced or table-read?**
   - Option A: publish the missing events (`OpportunityStageChanged`,
     `OpportunityWon`, `OpportunityLost`, `QuotationSent`,
     `QuotationAccepted`, `QuotationRejected`, `LeadCreated`) and build the
     Timeline as a read over `core.domain_events` filtered by
     `aggregate_id`. Pro: reuses the Event Bus exactly as instructed;
     gives Dashboard/notifications/future modules the same data for free.
     Con: more upfront work (six new event-publish call sites across
     existing functions).
   - Option B: build the Timeline as a `UNION` read across existing
     tables' own `updated_at`/status columns plus Activities. Pro: less
     upfront work. Con: coarser granularity (a row's `updated_at` only
     shows the LAST change, same limitation already flagged in
     `SECURITY_REVIEW.md` section 1.10 for the Checklist Engine), and
     doesn't reuse the Event Bus, which the phase's own rules require.
   - **Recommendation**: Option A. It directly satisfies "Reuse existing
     Event Bus" and "Keep Event-driven architecture" from this phase's own
     rules, and every missing event in the Gap Analysis section 4 is cheap
     to add (one `INSERT INTO core.domain_events` per existing function,
     following the exact pattern already proven six times over in
     Finance/Education/Immigration/Checklist).

2. **Activities table shape: generic polymorphic, or two Lead/Opportunity-specific tables?**
   - **Recommendation**: one polymorphic `crm.activities` table
     (`owner_type` in `('lead', 'opportunity')`, `owner_id uuid`), mirroring
     `documents.checklist_instances`' own proven `owner_type`/`owner_id`
     pattern. A Lead's activities and an Opportunity's activities are the
     same underlying capability (a task with a due date and a type) — no
     reason to duplicate the table.

These are recommendations, not decisions — flagged for approval alongside
this plan, per the instruction to wait before writing code.

---

## Milestone 1 — Real Dashboard

**Goal**: replace the Phase-1 proof-of-chain `/dashboard` page with a real
business dashboard a Sales Consultant or Manager actually opens every day.

**Scope**: read-only. No new tables, no new permissions, no new functions
— pure aggregation queries over `crm.leads`, `crm.opportunities`,
`crm.quotations`, `crm.contracts`, scoped by existing RLS exactly like
every other read in this codebase.

**Contents** (subject to refinement, not final UX):
- Pipeline summary: count of Opportunities per stage (reuses the exact
  grouping `/crm/pipeline` already computes).
- My open Leads (count + list, by status).
- Quotations awaiting my action (sent, not yet accepted/rejected).
- Recently signed Contracts (a small feed).

**Explicitly deferred to later milestones**: anything depending on
Activities (Milestone 5) or the Timeline event stream (Milestone 7) — an
"overdue tasks" widget belongs on the Dashboard eventually, but only once
Activities exist to aggregate.

**Independently deployable**: yes — a better Dashboard is useful on its
own with zero dependency on any other milestone.

**Verification**: real query correctness against seeded test data (does
the pipeline summary match `/crm/pipeline`'s own counts exactly?), RLS
re-confirmed (a Sales Consultant sees only their own scope, a Manager with
`manage_team` sees their branch).

---

## Milestone 2 — Lead Management completeness

**Goal**: close the SRS-009 gap this codebase's own comments already flag
— Lead Detail's missing Notes/Documents/Timeline tabs — plus the
reassignment gap from the Gap Analysis section 3, since both are
Lead-Management-completeness items independent of Activities/Opportunity
work.

**Scope**:
- `crm.reassign_lead(p_lead_id, p_new_assigned_to)` — new function,
  `crm.lead.reassign` permission (new, `manage_team`-holder-only by
  default), explicit internal check, matching every other transition
  function's shape.
- A Notes capability on Lead Detail — **only if a dedicated `crm.notes`
  table doesn't already make sense to share with Opportunity/Activities**;
  recommend deferring "Notes" specifically to Milestone 5 (Activities),
  since a "Note" and a "completed Activity of type note" are arguably the
  same thing, and building a THIRD polymorphic table for what Activities
  already covers would violate this phase's own "do not duplicate
  functionality" rule. Flagged as an open question for approval, not a
  final decision.
- Lead Detail UI gains a reassignment control (Manager-only, permission-gated).

**Independently deployable**: yes.

**Verification**: real reassignment test (Manager reassigns, RLS
re-confirms the new assignee can now see it, the old assignee's own-scope
view no longer shows it unless they also hold `manage_team`).

---

## Milestone 3 — Opportunity Management completeness

**Goal**: give Opportunity the same reassignment capability as Milestone
2 gives Lead, and publish the missing `OpportunityStageChanged`/
`OpportunityWon`/`OpportunityLost` events (Milestone 0's Option A),
without which the Timeline (Milestone 7) has nothing to read for
Opportunities.

**Scope**:
- `crm.reassign_opportunity()`, `crm.opportunity.reassign` permission —
  same shape as Milestone 2's Lead equivalent.
- Add event publishing to `crm.update_opportunity_stage()`,
  `crm.mark_opportunity_won()`, `crm.mark_opportunity_lost()` — each gets
  one `INSERT INTO core.domain_events` at the end, following the exact
  pattern already proven in `crm.mark_contract_signed()`/
  `documents.verify_checklist_item()`. No subscriber needs to exist yet
  (same "published, pending, no handler required" pattern the Event Bus
  dispatcher already documents as correct behavior) — Milestone 7 is the
  first real reader.

**Independently deployable**: yes — reassignment and event publishing are
both useful/correct on their own, with zero dependency on Milestone 7
actually consuming the events yet.

**Verification**: real reassignment test (same shape as Milestone 2);
real event-publish test (does moving a stage / marking Won/Lost produce
exactly one correctly-shaped event in `core.domain_events`, following the
same verification rigor as every other event in this codebase's history).

---

## Milestone 4 — Quotation approval workflow

**Goal**: close the Gap Analysis section 7 finding — wire up the
`pending_approval`/`approved` states that exist in the schema but have no
function.

**Scope**:
- `crm.submit_quotation_for_approval()`, `crm.approve_quotation()` —
  mirroring `crm.submit_contract_for_approval()`/`crm.approve_contract()`'s
  exact shape (which already implements this same pattern for Contracts).
- `crm.send_quotation()`'s precondition (currently `status in ('draft',
  'approved')`) needs no structural change — routing every Quotation
  through approval, or only above a threshold, is the open design
  question. **Open question**: is a discount/value threshold in scope
  for this phase, or does every Quotation require approval once this
  workflow exists? Recommend the latter for simplicity this phase
  (matches Contract's own current all-quotations-approved pattern), with
  threshold-based conditional approval flagged as later work, not
  blocking this milestone.
- New permission: `crm.quotation.approve`, seeded the same way
  `crm.contract.approve` was (manager-level roles only, not the
  submitting consultant).

**Independently deployable**: yes.

**Verification**: real Postgres test mirroring the Contract approval
tests already in this codebase's history — consultant submits, cannot
self-approve, manager approves, consultant can then send.

**Note on the "Document Engine" open question from the Gap Analysis**:
if Quotation is meant to produce an actual downloadable/sendable document
(PDF), that is a SEPARATE, larger milestone (would need real PDF
generation, likely via the existing `pdf` skill this environment already
has, plus a Supabase Storage bucket following the exact pattern
`documents.uploaded_files`/migration 050 already established) — not
folded into this milestone, and not assumed in scope without explicit
confirmation, per the Gap Analysis's own flagging of this as unconfirmed.

---

## Milestone 5 — Activities & Tasks

**Goal**: the single largest net-new capability in this phase. Depends on
Milestone 0's schema-shape decision being approved first.

**Scope**:
- `crm.activities` table: `id, company_id, branch_id, owner_type
  ('lead'|'opportunity'), owner_id, activity_type ('call'|'email'|
  'meeting'|'follow_up'|'note'), subject, description, due_at, status
  ('pending'|'completed'|'cancelled'), assigned_to, completed_at,
  completed_by` + standard audit columns. RLS: same four-layer shape as
  every other CRM table (`crm.activity.view`/`.manage_team` gate).
- `crm.create_activity()`, `crm.complete_activity()`,
  `crm.reassign_activity()` (if reassignment is in scope) —
  each with its own explicit permission check.
- `ActivityCompleted` event on completion (feeds Milestone 7).
- UI: an Activities section on both Lead Detail and Opportunity Detail
  (same component, parameterized by owner — following the exact
  `ChecklistCard`/`getChecklistForOwner(ownerType, ownerId)` reuse pattern
  the Document Checklist Engine already proved generic across Immigration
  and Education); a "My Tasks Today" widget, likely surfaced on the
  Dashboard (Milestone 1) as a follow-up enhancement once both exist.

**Independently deployable**: yes, once Milestone 0's shape decision is
settled — this milestone does not depend on Milestones 1-4.

**Verification**: full CRUD + completion flow against real Postgres;
explicit test that an activity's `owner_type`/`owner_id` correctly scopes
visibility exactly like the Checklist Engine's own owner-polymorphism
does (a direct, deliberate reuse of a pattern already proven, not a new
one being invented).

---

## Milestone 6 — Contract's fuller lifecycle (optional)

**Goal**: close the Gap Analysis section 7 finding for Contract's six
unused terminal/intermediate states.

**Scope**: this is explicitly the SMALLEST, most optional milestone in
this plan — flagged for the team to confirm is actually wanted this phase
(it wasn't in the user's 7-item priority list at all). If confirmed:
- `crm.activate_contract()` (signed -> active), `crm.complete_contract()`
  (active -> completed) at minimum; `expired`/`cancelled`/`terminated`
  likely need their own reasons/triggers that aren't yet specified
  anywhere in this codebase's sourced material — **recommend deferring
  those three specifically** until a real business trigger for them is
  defined, rather than building unused transitions speculatively.

**Independently deployable**: yes, and also independently *skippable* —
this milestone can be dropped from this phase entirely with zero impact
on any other milestone.

---

## Milestone 7 — Opportunity Timeline

**Goal**: the capstone of this phase, and the reason Milestone 3's event
publishing needs to land first.

**Scope**: a read-only Timeline component reading a `UNION` of:
`core.domain_events` (filtered `aggregate_id = opportunity.id` OR
`aggregate_id = lead.id` for events published before the Opportunity
existed — `LeadCreated`, `LeadQualified`), `crm.activities` (once
Milestone 5 exists), rendered as a single chronological feed on both
Lead Detail and Opportunity Detail (same component, same
`owner_type`/`owner_id` parameterization already established by
Milestone 5's Activities and the Checklist Engine before it).

**Depends on**: Milestone 3 (events must exist to read) and, for full
value, Milestone 5 (Activities feed into the same timeline) — the only
milestone in this plan with a real dependency, by nature of being the
capstone.

**Independently deployable**: the Timeline component itself can ship as
soon as Milestone 3's events exist, even before Milestone 5 — it will
just show fewer event types until Activities also lands, which is a
legitimate, working intermediate state, not a broken one.

**Verification**: real end-to-end test — qualify a Lead, move it through
several Opportunity stages, send/accept a Quotation, sign a Contract, and
confirm the Timeline shows every one of those events in the correct
chronological order, sourced from real `core.domain_events` rows, not
mocked data.

---

## Explicitly out of scope for this phase

(Carried from the Gap Analysis, restated here so the plan itself is a
complete scope boundary, not just a todo list.)

- Customer 360 / `crm.customers` (SRS-012) — not in the user's priority
  list; every other milestone here continues to anchor on Lead/Opportunity
  as it already does today.
- Real AI Copilot Panel content — the AI Gateway is ready to be called,
  but no milestone above requires it. If desired, it is a clean addition
  to Milestone 5 (e.g., "AI-suggested next Activity") or Milestone 1
  ("AI-summarized pipeline health") *after* this phase's core milestones
  land, not a prerequisite for any of them.
- Quotation PDF/document generation — flagged as unconfirmed scope in the
  Gap Analysis; not assumed here either.
- Any change to the Document Checklist Engine, Event Bus dispatcher
  mechanics, or AI Gateway internals — all three are reused as-is,
  per this phase's own rules.

## Suggested build order

Milestones 1, 2, 4, and 5 have no dependencies on each other and can be
built in any order (or in parallel across sessions). Milestone 3 should
land before Milestone 7. Milestone 6 can be dropped or done anytime,
independent of everything else. A reasonable sequential order, purely for
one-thing-at-a-time clarity:

**1 (Dashboard) -> 2 (Lead completeness) -> 3 (Opportunity completeness +
events) -> 5 (Activities) -> 4 (Quotation approval) -> 7 (Timeline) -> 6
(Contract lifecycle, optional)**

— matching the user's own priority order except moving Milestone 3's
event-publishing earlier relative to Quotation approval (4), since
Timeline (7) depends on 3, not on 4, and there's no reason to delay
unblocking 7 behind 4 if 4 takes longer than expected.

## Awaiting approval

Per the instruction opening this phase: no code will be written until
this plan (and Milestone 0's two open questions specifically) is
reviewed and approved.
