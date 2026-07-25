# CRM Core — Gap Analysis

**Scope**: SRS-007 through SRS-015 (CRM domain, "Deep" coverage per
`PROJECT_DOCUMENTATION.md`'s SRS Coverage Status table) against the
current implementation in this repository. Method: read the actual code
(migrations, Server Actions, UI) and cross-referenced every explicit
`SRS-0XX` comment already present in it — this codebase has consistently
cited which SRS section it was implementing or *deliberately deferring*
at every step, which makes this audit traceable to specific lines rather
than a memory exercise. Where a code comment says "future work" or
"simplified for this round," that is treated as an authoritative,
self-reported gap, not a guess.

**Caveat on sourcing**: the original SRS-007-015 documents themselves
(pre-existing project documents from before this build sequence began)
are not present as files in this workspace to re-read verbatim — this
analysis is built from (a) `PROJECT_DOCUMENTATION.md`'s canonical
decisions (section 7's Lead-to-Contract Lifecycle, section 6's module
boundaries, section 9's RLS strategy), (b) `SRS_AMENDMENTS_LOG.md`'s
itemized corrections, and (c) every specific SRS section number already
cited in this codebase's own migrations and components, which is
extensive and specific enough to ground real gaps rather than invent
them. Anything below not traceable to one of these sources is marked as
such.

---

## 1. What exists today (verified against the actual codebase)

| Area | Status | Evidence |
|---|---|---|
| Lead List | Built | `src/app/(app)/crm/page.tsx`, cites SRS-008 |
| Create Lead | Built | `src/app/(app)/crm/new/page.tsx`, `features/crm/actions.ts` cites SRS-010 |
| Lead Detail | Built, explicitly simplified | Own comment: "SRS-009 (amended, simplified for this Phase 2 slice: no Tabs/Timeline/Notes/Documents yet... Full screen-level parity with SRS-009's spec is future work." |
| Lead qualification | Built | `crm.qualify_lead()`, one Opportunity per Lead, publishes `LeadQualified` |
| Opportunity Pipeline Board | Built | `/crm/pipeline`, cites SRS-011, six-column Kanban-style board, dropdown stage-move (not drag-and-drop) |
| Opportunity Detail | Built, no dedicated screen spec followed | Own comment: "SRS-013/SRS-011 (amended) don't yet have a dedicated screen spec for this exact view... this is the minimal workspace" |
| Quotation (create/send/accept/reject) | Built | `crm.quotations`, versioned, cites SRS-014 |
| Contract (submit/approve/send/sign) | Built | `crm.contracts`, cites SRS-015, ends in `ContractSigned` |
| Dashboard | Not built — a Phase-1 proof-of-chain stub | `src/app/(app)/dashboard/page.tsx`'s own text: "Real business dashboards (SRS-023) come later — this page exists to prove the full Login -> Auth -> Role -> Branch -> Permissions chain resolves" |
| Activities & Tasks | Not built at all | Zero tables, zero UI, zero permissions — confirmed by search |
| Opportunity Timeline | Not built at all | Zero implementation; only unrelated matches for the word "timeline" (a CSS tab component, a code comment) |
| Customer 360 (SRS-012) | Not built at all | `crm.customers` does not exist; `crm.opportunities.customer_id` is a nullable column with no table behind it, `lead_id`/contact fields stand in as a workaround everywhere a real Customer record should exist |
| AI Copilot Panel | Structural stub only | `components/layout/ai-copilot-panel.tsx`'s own comment: references SRS-008 section 3/SRS-009 section 3's screen specs but is "a structural stub" with no real AI Gateway wiring |

---

## 2. Missing tables

| Table | Needed for | Notes |
|---|---|---|
| `crm.activities` (or `crm.tasks` + `crm.activities` split — see Implementation Plan's open question) | Activities & Tasks (priority 4) | No schema exists. Needs to support: task type (call/email/meeting/follow-up), due date, assigned_to, status (pending/completed/overdue), and a polymorphic link to Lead OR Opportunity (two nullable FKs, or the same `owner_type`/`owner_id` polymorphic pattern already proven by the Document Checklist Engine — see Implementation Plan). |
| `crm.customers` (SRS-012) | Customer 360 | Out of the "CRM Core" priority list the user just gave (Dashboard -> Lead -> Opportunity -> Activities -> Quotation -> Contract -> Timeline) — not required for this phase, but its absence is why "Opportunity Timeline" and "Activities" will need to anchor on Lead/Opportunity rather than a unified Customer record, and why a returning customer still gets treated as a brand-new Lead every time (a known, pre-existing limitation, unchanged by this phase). |
| No new table needed for Opportunity Timeline | Priority 7 | This can very likely be a read-only, computed view, not a new table — see section 5 below. |
| No new table needed for Dashboard | Priority 1 | Aggregation queries over existing tables (`crm.leads`, `crm.opportunities`, `crm.quotations`, `crm.contracts`, plus `crm.activities` once it exists) — no new table required. |

## 3. Missing APIs (Postgres functions / Server Actions)

| Function | Purpose | Precedent to follow |
|---|---|---|
| `crm.create_activity()` / `crm.complete_activity()` / `crm.reassign_activity()` | Activities & Tasks CRUD | Follow the exact shape of `crm.qualify_lead()`/`documents.upload_checklist_document()` — explicit permission check inside the function, not just RLS. |
| A reassignment function for Leads/Opportunities (e.g., `crm.reassign_lead()`) | Sales Manager moving a Lead/Opportunity to a different Sales Consultant | Not built at all. Currently `assigned_to` is set once at creation and never changed by any function — confirmed by grep, no `update ... set assigned_to` exists anywhere in the CRM migrations. This is a real, notable gap for day-to-day usability (a manager cannot currently rebalance workload). |
| Dashboard aggregation queries | Priority 1 | Plain `SELECT ... GROUP BY` queries via Supabase client, likely no new Postgres function needed — RLS already scopes every underlying table correctly, so a query-layer read (not a function) is the right shape here, consistent with how `getOpportunities()` already works. |
| Opportunity Timeline read | Priority 7 | Same reasoning — a UNION-style read across `core.domain_events` (filtered by `aggregate_id`), `crm.quotations`, `crm.contracts`, and (once built) `crm.activities`, not a new mutating function. |

## 4. Missing events

Per `PROJECT_DOCUMENTATION.md` section 8.2's Event Catalog and this
codebase's own established pattern (every meaningful state change
publishes to `core.domain_events`), the following CRM state changes
currently do NOT publish any event, unlike `ContractSigned`/`ChecklistCompleted`:

| Missing event | Currently happens silently in |
|---|---|
| `LeadCreated` | `createLead()` — no event |
| `LeadQualified` | Already exists — `crm.qualify_lead()` does publish this (confirmed, migration 014) — no gap here, listed for completeness |
| `OpportunityStageChanged` | `crm.update_opportunity_stage()` — no event, even though this is exactly the kind of state transition a Dashboard/Timeline/notification would want to react to |
| `OpportunityWon` / `OpportunityLost` | `crm.mark_opportunity_won()` / `crm.mark_opportunity_lost()` — no event published (only `crm.mark_contract_signed()` downstream of Won publishes anything, via the Contract path, not Opportunity itself) |
| `QuotationSent` / `QuotationAccepted` / `QuotationRejected` | All three Quotation functions — no event |
| `ActivityCompleted` | Doesn't exist yet (Activities don't exist) |

**Why this matters for this phase specifically**: "Opportunity Timeline"
(priority 7) is naturally built from these events, the same way
`ARCHITECTURE.md`'s sequence diagrams describe the Checklist Engine's own
event-driven flow. Building the Timeline without first deciding whether it
reads from `core.domain_events` (event-sourced) or reads directly from
each table's own `updated_at`/status history (simpler, but loses granular
history — e.g., three quotation status changes between two `updated_at`
snapshots) is the single biggest design decision this phase needs to make
early. See the Implementation Plan's Milestone 7.

## 5. Missing UI

| Screen/component | Priority | Notes |
|---|---|---|
| Real Dashboard | 1 | Current `/dashboard` is a Phase 1 debug page, not a business dashboard. Needs: pipeline summary (counts by stage), overdue Activities, recent Leads, a small chart or two — scope to be finalized in the Implementation Plan, not this document. |
| Activities & Tasks list/detail, "My Tasks Today" widget | 4 | Doesn't exist. |
| Quotation PDF/document generation or export | Implied by SRS-014's "Document Engine" naming, unconfirmed without the source text | Currently a Quotation only exists as in-app data (`QuotationCard`) — there is no generated document artifact a Sales Consultant could send to a customer outside the app. Flagged as an open question for the Implementation Plan, not assumed as in-scope. |
| Lead Detail's Notes/Documents/Timeline tabs | Called out in SRS-009, explicitly deferred | Should likely be built alongside Activities (priority 4) and Timeline (priority 7), since a Lead-level timeline and an Opportunity-level timeline are the same underlying capability applied to two owner types. |
| Opportunity Timeline view | 7 | Doesn't exist in any form. |
| Reassignment UI (change a Lead/Opportunity's `assigned_to`) | Not in the user's priority list, but blocked on the missing API in section 3 | Flagged, not scheduled — see Implementation Plan's "explicitly out of scope this phase" list. |
| Real AI Copilot Panel content | Referenced but stubbed | The panel shell exists (`components/layout/ai-copilot-panel.tsx`) but has no real AI Gateway-backed content. Whether "CRM Core" should wire this up (e.g., AI-suggested next action on a Lead/Opportunity) is an open question for the Implementation Plan — the AI Gateway itself is fully built and ready to be called (`submitAIJob()`), so this would be additive, not foundational, work. |

## 6. Missing permissions

Current `crm.*` permission set (18 total, confirmed live from
`core.permissions`) covers Lead/Opportunity/Quotation/Contract CRUD and
transitions. Missing, needed for this phase's priorities:

| Permission | For |
|---|---|
| `crm.activity.view` / `.create` / `.complete` / `.manage_team` | Activities & Tasks — follow the exact `crm.lead.*` shape (own + manage_team split) already established |
| `crm.lead.reassign` / `crm.opportunity.reassign` | Only if reassignment (section 3) is pulled into this phase's scope — otherwise deferred alongside it |
| Nothing new for Dashboard or Timeline | Both are read-only aggregations over data already gated by existing `crm.lead.view`/`crm.opportunity.view`/etc. — no new permission needed, consistent with how every other read-only aggregation in this codebase (e.g., `getOpportunities()`) works |

## 7. Missing workflows

- **Quotation approval workflow** (`pending_approval` -> `approved`): the
  `status` value exists in the `CHECK` constraint (migration 016) but no
  function transitions a Quotation into or out of it — every Quotation
  currently goes `draft` -> `sent` directly, skipping approval entirely,
  regardless of discount size or value. SRS-014 section 16 is cited
  elsewhere in this codebase (`seed_contract_permissions.sql`'s comment)
  as specifying an approval-threshold pattern for Contracts, which was
  built; the identical pattern for Quotations was not.
- **Contract's fuller lifecycle** (`internal_review`, `active`,
  `completed`, `expired`, `cancelled`, `terminated`): all six exist in the
  schema's `CHECK` constraint (migration 020) but have zero functions
  touching them — a signed Contract has no further lifecycle in this
  codebase at all today (it just stays `signed` forever).
- **Lead/Opportunity reassignment**: covered in sections 3/6 above.
- **Task/Activity reminders**: naturally follows Activities existing at
  all — not a distinct gap beyond "Activities don't exist yet."

## 8. Explicitly NOT gaps (already correctly handled, listed to avoid re-litigating)

- Lead -> Opportunity -> Quotation -> Contract -> `ContractSigned` is
  complete and has been extensively verified against real Postgres across
  many earlier rounds (see the main `README.md`'s verification tables) —
  this phase should not need to touch that core chain's logic at all, only
  build the surrounding Dashboard/Activities/Timeline experience around
  it.
- The Event Bus, AI Gateway, Document Checklist Engine are all real,
  stable, and — per the instruction opening this phase — the Checklist
  Engine specifically is now frozen. Nothing in this gap analysis proposes
  changing any of them; sections 4 and 5's open questions are about
  whether CRM Core *reuses* them (events, AI Copilot), not whether they
  need to change.
- RLS, module boundaries, and the four-layer permission strategy are
  already correctly applied to every existing CRM table — this phase's
  new tables (`crm.activities`, if built) should follow the identical
  pattern, not invent a new one.
