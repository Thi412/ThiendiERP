# CRM Core Review — Dashboard, Lead Management, Opportunity Management

**Scope**: Milestones 1-3 only, as built and approved. No new code was
written to produce this review — every finding below was investigated
directly (Postgres queries, `grep`/`wc` against the actual source, and in
two cases, live tests of code paths that had never actually been
exercised end-to-end before). Two of the ten sections below required
running a real test to reach a conclusion, not just reading code.

---

## 1. UX consistency

**Finding — Low, postpone.** Lead List and Opportunity List are visually
and structurally consistent (same filter bar layout, same table
conventions, same badge usage) — this was deliberate (Milestone 3 was
built by mirroring Milestone 2's shape exactly). No inconsistency found
between them. The one asymmetry: Lead List has bulk-selection checkboxes
(Milestone 2 scope); Opportunity List does not (not requested in
Milestone 3's scope). Not a defect — just worth noting for whoever scopes
a future "Opportunity bulk actions" milestone, so it's an intentional gap,
not a forgotten one.

## 2. Navigation flow

**Finding — Medium, recommend fixing before Milestone 4.** The main
sidebar (`components/layout/nav-items.ts`) has exactly one CRM entry:
`{ label: "CRM", href: "/crm" }`. There is no direct sidebar link to
`/crm/opportunities` (List) or `/crm/pipeline` (Board) — both were built
as reachable, but the only paths to them today are: the "Pipeline" button
on Lead List, the cross-link Milestone 3 added on `/crm/pipeline` itself,
or navigating via a Lead's linked Opportunity. A user who lands on
`/crm` and never happens to click through has no direct way to discover
Opportunities exist as their own section.

**Impact**: real discoverability gap for a daily-use tool — "Opportunity
Management" is one of this phase's three headline capabilities but isn't
reachable from the main nav.

**Recommended solution**: expand the sidebar's single "CRM" entry into a
small sub-nav (Leads / Opportunities / Pipeline), matching the pattern
`components/settings/settings-nav.tsx` already established for Settings'
own multi-screen section. This is a navigation fix, not a new feature —
low risk, no schema/permission implications.

**Fix now or postpone**: recommend fixing now, before Milestone 4 adds
Activities (which will need its own discoverability story too, and
compounding the same gap across more screens makes it a bigger fix
later).

## 3. Permission model

**Finding — none, verified clean.** Checked live: `crm.lead.reassign`,
`crm.opportunity.reassign`, `crm.lead.manage_team`, and
`crm.opportunity.manage_team` are all granted to the identical role set
(`branch_manager`, `ceo`, `sales_manager`, `super_admin`) — fully
consistent, no role has one but not its sibling. All 20 `crm.*`
permissions follow the same `module.action` naming convention with no
inconsistencies found.

## 4. Business workflow

**Finding — Medium, recommend a decision, not necessarily a fix now.** A
Lead's own `status` never changes once its Opportunity is marked Won or
Lost — confirmed live against real data (multiple Leads sit permanently
at `qualified` status even though their linked Opportunity is `won` or
`lost`). Checking the schema: `crm.leads.status`'s `CHECK` constraint has
no `closed_won` value at all (only `qualified`, `closed_lost`,
`archived`), meaning this may well be by design — the original
architecture (`PROJECT_DOCUMENTATION.md` section 7.2) treats "Qualified"
as the Lead's own terminal state, with the Opportunity carrying the deal
forward as a genuinely separate lifecycle. That reading is internally
consistent with the codebase's own module-boundary philosophy.

**Impact if left as-is**: Lead List filtered to "Qualified" accumulates
leads whose deals closed long ago, with no visual signal distinguishing
"actively being worked as an Opportunity" from "already won/lost weeks
ago" — a real, growing UX/reporting quality issue, not a data-integrity
one.

**Recommended solution**: don't change the Lead status model (it's
architecturally sound as-is) — instead, surface the linked Opportunity's
current status as a secondary badge on Lead List/Detail wherever a Lead
shows `qualified`, so the closed-deal signal is visible without touching
the Lead's own state machine.

**Fix now or postpone**: postpone — genuinely a UX polish item, not
blocking, and better scoped alongside Milestone 4's Activities work
(which will also want to show cross-referenced status at a glance).

## 5. Event model

**Finding — none critical; one real verification gap closed during this
review.** All CRM events (`LeadCreated`, `LeadQualified`,
`LeadReassigned`, `OpportunityCreated`, `OpportunityStageChanged`,
`OpportunityWon`, `OpportunityLost`, `OpportunityReassigned`) follow the
same `EntityPastTenseVerb` naming convention, all correctly carry
`correlation_id`/`actor_id`, all correctly scope to their aggregate.

**However**: querying live event data revealed `OpportunityLost` and
`OpportunityReassigned` had never actually fired in this codebase's
history — every prior test of `mark_opportunity_lost()`/
`reassign_opportunity()` exercised only their blocked paths (permission
denial, cross-tenant denial, same-status/same-assignee no-op), never a
genuine success. This review ran both success paths live for the first
time: both now confirmed correct (`OpportunityLost` publishes with the
right `reason` and `previous_status`; `OpportunityReassigned` publishes
with the right `previous_assigned_to`/`new_assigned_to`, both with
correct `actor_id`). No bug was found — but this is worth naming plainly:
Milestone 3's own verification had a real coverage gap (it proved every
guard rail worked without ever proving the door it was guarding actually
opens). Recorded here as a process note for future milestones' own
verification scripts, not as a defect in the shipped code.

## 6. Performance

**Finding — Medium, recommend fixing before production scale, not
urgent at current data volume.** Both Lead List's and Opportunity List's
search use `ilike '%term%'` (a leading wildcard) against `full_name`/
`phone`/`email`/`name`. Checked live: no `pg_trgm` extension is
installed, and no trigram/GIN index exists on any of these columns —
only plain B-tree indexes (which a leading-wildcard `ILIKE` cannot use at
all). At the current handful of test rows this is invisible; at a real
company's scale (thousands of Leads/Opportunities), every search becomes
a full sequential scan.

**Recommended solution**: `CREATE EXTENSION IF NOT EXISTS pg_trgm;` plus
`CREATE INDEX ... USING gin (full_name gin_trgm_ops)` (and equivalently
for `crm.opportunities.name`). A small, standard, low-risk migration —
does not change any RLS policy, function, or application code; the
existing `.ilike()` calls start using the new index automatically.

**Fix now or postpone**: postpone is reasonable given current real data
volume is nowhere near where this matters, but flag it explicitly so it
doesn't get rediscovered the hard way after a company has real production
data — recommend doing it opportunistically alongside Milestone 4 rather
than waiting for a performance complaint.

## 7. RLS

**Finding — none, verified clean.** `expected_close_date`/`notes`
(Opportunity) and `tags`/`next_follow_up_at` (Lead), both added via plain
`ALTER TABLE ADD COLUMN`, automatically inherit their table's existing
row-level policies (Postgres RLS is row-scoped, not column-scoped) — no
separate policy was needed or is missing. `getAssignableUsers()`
(Milestone 2, reused in Milestone 3) correctly relies on `core.users`'
own existing RLS (company + branch/self scoping) — re-confirmed this
doesn't leak cross-branch names beyond what that policy already permits
elsewhere in the app.

## 8. Code duplication

**Finding — Low today, but flagged as the clear trigger point for
Milestone 4.** Four component pairs are near-duplicates, built by
deliberately mirroring Milestone 2's shape for Milestone 3 (an explicit,
documented choice both times, consistent with this codebase's own "two
occurrences is normal, don't abstract prematurely" standard from the
Checklist Engine round):

| Lead component | Opportunity component | Lines (L / O) |
|---|---|---|
| `lead-list-filter-bar.tsx` | `opportunity-list-filter-bar.tsx` | 111 / 90 |
| `lead-meta-editors.tsx` | `opportunity-meta-editors.tsx` | 111 / 79 |
| `lead-reassign-form.tsx` | `opportunity-reassign-form.tsx` | 69 / 62 |
| `lead-activity-timeline.tsx` | `opportunity-stage-history.tsx` | 45 / 48 |

**Impact**: none today — each pair is independently readable and correct.
The impact is entirely forward-looking: Milestone 4 (Activities & Tasks)
is explicitly scoped to be reusable across Lead, Opportunity, Student,
Immigration Case, Employee, and Partner. If Activities' own UI is built
as a third copy-pasted set (following this same pattern), that's the
third occurrence — and per this codebase's own established rule ("if a
third module confirms the identical shape, that's the trigger to
abstract"), continuing to copy-paste past that point would be the actual
mistake, not the two occurrences that already exist.

**Recommended solution**: do not refactor Lead/Opportunity's existing
four pairs right now (they work, and touching working, already-verified
code for a purely structural reason carries real regression risk for no
functional gain). Instead, when Milestone 4 is scoped, design Activities'
own reassignment/meta-editor/history components generically from the
start (parameterized by `ownerType`/`ownerId`, matching the Document
Checklist Engine's own proven polymorphic pattern) — and if that generic
design turns out to also cleanly absorb Lead's and Opportunity's existing
four pairs, that consolidation becomes a natural, low-risk cleanup
alongside Milestone 4 rather than a separate, riskier refactor of
already-shipped code done for its own sake.

**Fix now or postpone**: postpone the existing pairs; treat this finding
as a design input for Milestone 4, not a standalone task.

## 9. Reusable components

**Finding — none, positive.** `Pagination` (built in Milestone 2) was
reused unchanged in Milestone 3 with zero modification — a genuine proof
the component was built generically enough the first time.
`getLeadActivityHistory()`'s single-aggregate `core.domain_events` read
shape was intentionally copied (not abstracted) for
`getOpportunityStageHistory()`, and `getStudentForOpportunity()` (from
the Education integration round) was reused as-is on Opportunity Detail
with no changes — confirming the "generic the first time when it's cheap
to do so, don't force it when it's not yet clear" instinct already
established elsewhere in this codebase is holding up correctly here too.

## 10. Future extensibility

**Finding — none blocking; two specific recommendations for Milestone
4's own design, not for this review's scope to implement.**

- The polymorphic `owner_type`/`owner_id` pattern (proven by the Document
  Checklist Engine across Immigration and Education, and already the
  explicitly approved design for Activities & Tasks) is the correct
  foundation — nothing found in Dashboard/Lead/Opportunity's own
  architecture conflicts with or complicates that plan.
- `core.publish_domain_event()`'s `correlation_id`/`actor_id` contract
  (established in Milestone 2, reused correctly by every Milestone 3
  event) is ready for Activities to adopt directly with no changes needed
  — Activities' own `ActivityCreated`/`ActivityCompleted` events should
  follow the identical call shape already proven three times over (Lead,
  Opportunity, and — going back further — Immigration/Education's
  ContractSigned handlers).

---

## Summary

| # | Area | Severity | Fix now or postpone |
|---|---|---|---|
| 2 | Navigation flow — Opportunities/Pipeline not in main sidebar | Medium | **Fix now**, before Milestone 4 |
| 4 | Business workflow — closed Opportunity status not reflected on Lead | Medium | Postpone (UX polish, pair with Milestone 4) |
| 5 | Event model — `OpportunityLost`/`OpportunityReassigned` had a verification gap (now closed, no bug found) | Informational | N/A — already resolved during this review |
| 6 | Performance — no trigram index for `ILIKE` search | Medium | Postpone (do opportunistically alongside Milestone 4) |
| 8 | Code duplication — 4 Lead/Opportunity component pairs | Low | Postpone — design input for Milestone 4, not a standalone fix |

**No Critical or High-severity issues were found.** One Medium finding
(navigation) is recommended to fix before Milestone 4 begins, since it's
small, low-risk, and compounds if left for another milestone to add more
unreachable screens on top of. The remaining three Medium/Low findings
are explicitly recommended to postpone, each with a concrete plan for
when and how to address them (mostly: "as a natural input to Milestone
4's own design," not as separate work).

## Verdict

**CRM Core v1.0 is approved for freeze**, contingent on the Navigation
finding (#2) being addressed first — it is small enough that it does not
warrant delaying the freeze decision itself, only recommended to land
before Milestone 4 work begins so Activities doesn't compound the same
gap.
