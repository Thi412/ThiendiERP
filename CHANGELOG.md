# Changelog

All notable changes to Thiên Di OS are documented here. Format loosely
follows [Keep a Changelog](https://keepachangelog.com/); this project
didn't start one until the `crm-core-v1.0` tag, so everything before that
is summarized as a single retrospective entry rather than reconstructed
commit-by-commit.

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
