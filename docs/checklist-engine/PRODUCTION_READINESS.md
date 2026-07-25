# Document Checklist Engine — Production Readiness Assessment

Companion to `SECURITY_REVIEW.md` (the detailed findings) — this document
is the operational verdict: is the engine ready to stabilize as a
platform component, and what should happen before or after that.

## Verdict: READY, with two conditions already met and three residual gaps tracked

The engine is ready to be treated as a stable platform component **now
that migrations `00000000000053` and `00000000000054` are applied** — both
fix real, reproduced defects (one security, one correctness) found during
this review, not theoretical concerns. Neither required a schema change or
touched the public API contract. Three residual gaps are tracked below as
known limitations, none of which block this verdict.

## 1. What "production ready" means for this engine specifically

Given `API_CONTRACT.md` already exists and is the frozen contract:
production readiness here means (a) the contract is actually enforced at
the database grant level, not just documented, and (b) the two proven
consumers (Immigration, Education) can rely on the engine's documented
guarantees holding under real concurrent, multi-tenant usage — not just
single-user, sequential testing. Both are now true.

## 2. Security posture (see SECURITY_REVIEW.md for full detail)

Two Critical findings, both fixed and re-verified:
- Cross-tenant data creation via an under-restricted internal function
  (migration `00000000000053`).
- A global, un-scoped scheduled-job function reachable by any
  authenticated user (same migration).

Zero SQL injection surface (no dynamic SQL anywhere in this schema). Every
`SECURITY DEFINER` function's `search_path` is explicitly pinned. Every
Public function self-validates its own permission rather than relying on
RLS alone. The one remaining gap (1.10 in the security review — no
append-only audit log for Checklist mutations) is a completeness gap, not
a vulnerability, and is explicitly deferred to the observability
workstream rather than blocking this verdict.

## 3. Correctness under concurrency

One Critical finding, fixed and re-verified: concurrent verification of
the last two required items could silently leave an instance stuck at
`in_progress` forever, with `ChecklistCompleted` never firing. Fixed via
row-level locking (`SELECT ... FOR UPDATE`) that serializes the
completion-check per instance. Verified with real concurrent database
sessions (not simulated) both before the fix (reproducing the bug) and
after (confirming exactly one `ChecklistCompleted` event, correct final
state).

One narrower, lower-severity concurrency gap remains: truly simultaneous
uploads to the identical checklist item can produce a version-numbering
conflict, surfaced as a clean constraint-violation error to the second
uploader rather than corrupting data or silently overwriting a version.
Tracked as a UX polish item, not a readiness blocker — a document-upload
workflow rarely has two people uploading to the exact same item at the
exact same instant, and the failure mode when it does happen is safe
(an error, not silent data loss).

## 4. Multi-tenant isolation

Fully verified after the migration `00000000000053` fix: every table's RLS
policy correctly scopes by `company_id` (and `branch_id` where
applicable); the one path that bypassed this (an under-restricted
`SECURITY DEFINER` function) is closed. No other `SECURITY DEFINER`
function in this schema takes tenant-identifying parameters without an
equivalent restriction.

## 5. Failure recovery

**Partial failures**: every engine function is atomic within its own
transaction (or the caller's larger transaction, when called from a
module handler). A failure partway through `create_checklist_instance()`
(e.g., a bad template item) rolls back the ENTIRE calling transaction,
including the Case/Student record the calling module had just created.
**This is a real, honest trade-off worth naming explicitly**: it means a
single misconfigured template can block ALL new Cases/Enrollments for
that module until the template is fixed, rather than degrading gracefully
(e.g., creating the Case but skipping the checklist). Given this
codebase's consistent "all-or-nothing, atomic" design philosophy
throughout (every other cross-cutting function in this codebase — 
`crm.qualify_lead()`, `crm.mark_opportunity_won()`, every
`handle_contract_signed()` — makes the identical trade-off for the
identical reason: a silently-incomplete Case is worse than a retryable
failure), this is judged the correct choice, not an oversight. **Mitigating
factor**: `create_checklist_instance()`'s own error surface is narrow — the
only realistic failure mode is a data-integrity issue in a manually-created
template (e.g., a `NOT NULL` violation), which Settings' own Preview
feature (`ChecklistTemplatePreview`, built in the Template Management
round) is specifically designed to catch before a template is ever
activated.

**Retry safety**: every module's `handle_contract_signed()` is idempotent
via its own `processed_events` table, and `create_checklist_instance()` is
independently idempotent via `checklist_instances`' unique constraint —
retrying a failed `ContractSigned` delivery (the Event Bus dispatcher's
own retry/backoff mechanism) is safe and will not create duplicate Cases,
Students, or checklist instances.

**Compensation**: no compensating-transaction logic exists for a scenario
where a Case is created but its checklist creation is deliberately skipped
(e.g., a future decision to make checklist creation "best-effort" rather
than atomic with Case creation) — not needed today given the
all-or-nothing design in section 5's first paragraph, but would need
design work if that trade-off is ever revisited.

**Poison events**: an event that fails every retry attempt lands in
`core.domain_events_dead_letter` (the same mechanism proven in Phase 1 and
exercised by Finance/Education/Immigration's own rounds) — reviewable and
replayable via `/settings/event-bus` (built in the Settings SRS-024
round). No Checklist-Engine-specific dead-letter handling exists or is
needed; it inherits the Event Bus's existing mechanism entirely, since a
poisoned `ContractSigned` event is a CRM/module-level concern, not
something the Checklist Engine itself needs to handle differently.

**Dead-letter handling**: see above — fully inherited, no gap.

## 6. What this review deliberately did NOT do

- Did not audit CRM, Finance, or any other module's own functions —
  scope was the `documents` schema and its two integration points only,
  as requested.
- Did not implement the SDK or observability layer — those remain paused
  per this round's explicit instruction, to resume now that this review
  is clean.
- Did not add the append-only audit log (section 2's tracked gap) —
  correctly belongs to the observability workstream, not this review.
- Did not add pagination to `getTemplateFamilies()` — not urgent at
  current scale, tracked for later.

## 7. Recommendation

Proceed to the SDK and observability layer. Fold the audit-log gap
(section 2) and the version-numbering retry UX polish (section 3) into
the observability workstream's scope, since both are naturally
"instrumentation and operational polish" concerns rather than correctness
or security defects requiring a dedicated fix cycle of their own.
