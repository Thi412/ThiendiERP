# Changelog

All notable changes to Thiên Di OS are documented here. Format loosely
follows [Keep a Changelog](https://keepachangelog.com/); this project
didn't start one until the `crm-core-v1.0` tag, so everything before that
is summarized as a single retrospective entry rather than reconstructed
commit-by-commit.

## [erp-v1.0] — Full ERP roadmap complete

**Tagged `erp-v1.0`.** Continuing directly from `crm-core-v1.0` (Milestones
1-5: Platform Foundation, CRM Core, Activities Engine, Timeline Engine),
Milestones 6-15 were built continuously, each with its own real
PostgreSQL verification (including concurrency tests wherever a
FOR UPDATE lock mattered), TypeScript, UI, and regression pass before
moving to the next: 83 migrations total, 15 schemas, 39 routes.

### Milestone 6 — Quotation Management
Approval workflow (`submit_quotation_for_approval`/`approve_quotation`).
Found and fixed a real gap: `accept_quotation()` had no explicit
permission check at all, unlike its siblings.

### Milestone 7 — Contract Lifecycle
`activate_contract()`/`complete_contract()`/`cancel_contract()`.
`expired`/`terminated` deliberately left unwired — no real business
trigger was specified for them. Found and fixed: `mark_contract_signed()`
predated the `correlation_id`/`actor_id` convention entirely.

### Milestone 8 — Student Management
First real Student mutation (`update_student_status`). Added
`StudentEnrolled` — Education's own subscriber had never published an
event of its own. First proof Checklist/Activities/Timeline generalize to
a third module.

### Milestone 9 — Immigration Case Management
First real Case mutation. Deliberately generic, non-linear status
transitions — the real visa-processing sequence is business-process
knowledge this codebase does not have and should not guess at.

### Milestone 10 — Finance Foundation
`record_payment()`/`cancel_invoice()`. Found and fixed a real gap:
`finance.invoices` had no `UPDATE` RLS policy at all — `SELECT ... FOR
UPDATE` silently returned "not found" under RLS with no policy present.
Verified with a genuine concurrent-payment race test.

### Milestone 11 — Partner & University Management
A genuinely new module (`partners` schema) — Partners, Universities,
Agreements, a flat commission rate per Agreement (no invented tiering).

### Milestone 12 — Marketing CRM
Campaigns + Lead Attribution via additive UTM/`campaign_id` columns on
`crm.leads` (not a separate attribution table). Found and fixed: sales
roles had no way to see Campaigns to attribute a Lead to one.

### Milestone 13 — HR Foundation
Departments, Leave (request/approve/reject/cancel), Performance Reviews
(draft/submitted/acknowledged, with draft-stage privacy from the
reviewee). "Employee" and "Role" were **not** rebuilt — `core.users` and
`core.roles`/`core.permissions` already covered both since Phase 1.

### Milestone 14 — Reporting & BI
KPI Dashboard, Funnel, Revenue, Student Conversion, Consultant
Performance — entirely read-only, no new schema, same design principle
as the original Business Dashboard (Milestone 1).

### Milestone 15 — Automation Center
Event-triggered rules. Task/Reminder automation are real, working
features. Email automation stops at an honest point — no email provider
is configured anywhere in this codebase, so `send_email` rules queue to
an outbox and never claim to have been sent; wiring a real provider
(Resend/SendGrid/SES) is flagged as the one remaining decision, not
guessed at. Found and fixed two real bugs: the automation processor
called a human-permission-gated function from a no-session system
context (fixed by inserting directly, matching every ContractSigned
handler's own pattern), and it was missing the idempotency check every
other subscriber is required to have.

### Cross-cutting pattern, held throughout
Every new mutation function across all ten milestones: explicit internal
permission check (never RLS alone), `FOR UPDATE` row locking applied
proactively (not discovered via a race condition, the way the Checklist
Engine's own bug originally was), and `core.publish_domain_event()` with
`correlation_id`/`actor_id`/`branch_id` threaded through from the start.

---

## [crm-core-v1.0] — CRM Core frozen

**The first internally-tagged milestone.** CRM Core (Dashboard, Lead
Management, Opportunity Management) is now a stable, reviewed baseline.
Per `docs/crm-core/CRM_CORE_REVIEW.md`'s verdict: no Critical or High
findings; the one Medium finding blocking freeze (sidebar navigation
discoverability) is fixed in this release.

### Added
- **Navigation**: the sidebar's single "CRM" entry is now three direct,
  independently-highlighted entries — Leads (`/crm`), Opportunities
  (`/crm/opportunities`), Pipeline (`/crm/pipeline`) — plus the existing
  Dashboard entry. The Command Palette (which shares the same nav data)
  gains the same three entries automatically.
- Fixed a latent active-item ambiguity in the sidebar's own matching
  logic (a prefix match on `/crm` incorrectly also matched
  `/crm/opportunities/*`) — now resolved generically via "longest
  matching href wins," verified against 9 real pathname cases.

### CRM Core v1.0 scope (Milestones 1-3, all previously delivered, now frozen together)
- **Dashboard** (`/dashboard`): real business dashboard — pipeline
  summary, open Leads, Quotations awaiting action, recently signed
  Contracts. Replaces the Phase 1 proof-of-chain placeholder.
- **Lead Management**: reassignment (permission-gated, audited, event-
  published with `correlation_id`/`actor_id`), Tags, Next Follow-up,
  Activity History (event-sourced), and a fully searchable/filterable/
  sortable/paginated Lead List with UI-only bulk selection.
- **Opportunity Management**: the same reassignment/audit/event pattern;
  Stage History; Notes and Expected Close Date; a new searchable
  Opportunity List with Table and read-only Kanban views, alongside the
  existing interactive Pipeline Board (unchanged).
- **Event Infrastructure foundation** (built as a prerequisite,
  documented here since it underlies all of the above): `correlation_id`
  and `actor_id` added to `core.domain_events`; `core.publish_domain_event()`
  as the shared publish helper.

### Fixed (real bugs found via testing during this phase, not just reviewed)
- **Critical, cross-cutting**: `core.domain_events` had no `SELECT`
  policy for `authenticated` — every event publisher's sequence-number
  computation silently miscounted under RLS, invisible until a Lead could
  receive more than one event for the first time in this codebase's
  history. Fixed; re-verified against the pre-existing `qualify_lead()`
  as a regression check.
- **Critical, concurrency**: two simultaneous stage-transition attempts
  on the same Opportunity could race past each other. Fixed with
  `SELECT ... FOR UPDATE` row locking, proactively applied to every
  Opportunity mutation function; verified live with genuinely concurrent
  database sessions, both for two different valid transitions and two
  identical competing ones.

### Review
- `docs/crm-core/CRM_CORE_REVIEW.md`: full 10-point review (UX
  consistency, navigation, permissions, business workflow, event model,
  performance, RLS, code duplication, reusable components, future
  extensibility). One Medium finding (navigation) fixed in this release;
  three further Medium/Low findings explicitly postponed with documented
  rationale (Lead status not reflecting a closed Opportunity; missing
  `pg_trgm` index for search at scale; Lead/Opportunity component
  duplication flagged as Milestone 4's design input, not a standalone
  fix).

---

## [Unreleased history] — everything before this tag

Summarized retrospectively; see `README.md` for the full detail this
summary is drawn from.

- **Phase 1 (Foundation)**: multi-tenant Company/Branch/User/Role/
  Permission model with four-layer RLS, the Event Bus's transactional
  outbox pattern, the AI Gateway skeleton, and Settings' first slice
  (user/role/branch administration).
- **Phase 2 (Core CRM)**: the full canonical Lead -> Opportunity ->
  Quotation -> Contract lifecycle through `ContractSigned`, plus the
  Opportunity Pipeline Board.
- **Finance, Education, Immigration**: all three real `ContractSigned`
  subscribers, registered side-by-side on the same Event Bus dispatcher
  entry.
- **Settings (SRS-024)**: Branch CRUD, Roles & Permissions matrix, AI
  Routing configuration, Event Bus Dead Letter Queue review/replay.
- **SRS-026, Document Checklist Engine**: a generic, metadata-driven
  checklist engine (Templates -> Instances -> Items -> versioned Uploaded
  Files), proven reusable across two independent modules (Immigration,
  Education) with zero engine-level changes between them. Frozen as a
  stable platform component after a dedicated production-readiness
  security and architecture audit (`docs/checklist-engine/`) found and
  fixed two real Critical issues: a cross-tenant data-isolation
  vulnerability and a concurrency bug that could silently strand a
  checklist. Its Template Management UI (computed versioning, no schema
  changes) was built afterward on the same frozen foundation.
