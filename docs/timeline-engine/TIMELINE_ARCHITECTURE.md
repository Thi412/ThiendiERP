# Timeline Projection Engine — Architecture

**Status: Design only. No implementation code exists yet — this document
is Phase 2 of Milestone 5, produced after Phase 1's architecture review.
Phase 3 (implementation) begins only after this document is approved,**
per the explicit staging this milestone was given.

## 1. What this engine is, and is not

The Timeline is a read-only projection, never a second source of truth.
`core.domain_events` remains the only place event data is written. The
Timeline Engine contributes exactly one thing: `activities`-and-
`documents`-style generic read functions and one generic UI component,
both parameterized by `(aggregate_type, aggregate_id)` — nothing else.

The Timeline is scoped to one aggregate's own event history — the same
scope `LeadActivityTimeline` and `OpportunityStageHistory` already proved
out for Lead and Opportunity individually. It is explicitly not a
cross-aggregate "deal story" merging Lead + Opportunity + Contract into
one feed (see Phase 1's finding: `ContractSigned`'s `aggregate_id` is the
Contract's own id, not the Opportunity's — a Timeline scoped to the
Opportunity will not include it). If a merged, cross-aggregate view is
ever wanted, that is a distinct, larger feature built on top of this
engine (e.g., by unioning several `getTimeline()` calls client-side, or by
`correlation_id`), not a change to the Timeline Engine itself.

## 2. Data flow

```
Any module's mutation function (existing, unmodified)
        |
        v
core.publish_domain_event(aggregate_id, aggregate_type, event_name,
                           payload, published_by_module, company_id,
                           correlation_id, actor_id)
        |
        v
core.domain_events  (append-only, immutable, the ONLY write path)
        |
        |  read-only, RLS-scoped
        v
timeline.get_timeline_entries(aggregate_type, aggregate_id, ...)
   (a thin, generic Postgres function -- see section 9)
        |
        v
features/timeline/queries.ts -> getTimeline(aggregateType, aggregateId)
        |
        v
components/timeline/timeline-section.tsx  (<TimelineSection />)
```

No new table is written to. No module's existing mutation function
changes. A future module (Student, Immigration Case, Employee, Partner,
Finance) participates by doing exactly what Lead/Opportunity/Activities
already do: call `core.publish_domain_event()` with its own
`aggregate_type` string. Nothing else is required — not a migration, not
a registration step, not a Timeline-side code change.

## 3. Event flow

Every event already published by every existing module qualifies as a
Timeline entry with zero changes:

| Module | Aggregate type | Events already flowing in |
|---|---|---|
| CRM (Lead) | `lead` | `LeadCreated`, `LeadQualified`, `LeadReassigned` |
| CRM (Opportunity) | `opportunity` | `OpportunityCreated`, `OpportunityStageChanged`, `OpportunityWon`, `OpportunityLost`, `OpportunityReassigned` |
| Activities | `activity` | `ActivityCreated`, `ActivityCompleted`, `ActivityCancelled`, `ActivityReassigned` |
| Document Checklist Engine | `checklist_instance` | `ChecklistCompleted` |
| CRM (Contract) | `contract` | `ContractSigned` |
| Core (role admin) | `user_role_assignment` | `core.role_assigned` |

Every one of these is already correctly shaped (`aggregate_id`,
`aggregate_type`, `event_name`, `payload`, and — for everything published
since Milestone 2's foundation — `correlation_id`/`actor_id`). The
Timeline Engine adds no new event, changes no existing one.

## 4. Projection strategy: Option A (read directly), not Option B

Full tradeoff analysis is in the Phase 1 review. Summary of the decision:

- No dedicated projection table. A `SELECT ... WHERE aggregate_type = $1
  AND aggregate_id = $2 ORDER BY sequence_number` against
  `core.domain_events` is the projection — already indexed
  (`idx_domain_events_aggregate` on `(aggregate_id, sequence_number)`),
  already proven at this exact access pattern by two existing features.
- Rendering (icon/title/description) happens at read time, via a small
  event registry (section 8) — not stored, not precomputed, not a second
  copy of anything.
- This means "replay" is not a distinct operation the Timeline needs to
  support — there is nothing to replay into. The projection is
  `core.domain_events`, queried fresh every time. Section 10 elaborates.

## 5. The branch-scoping finding (from Phase 1) and its resolution here

Phase 1 found, and verified live, that `core.domain_events`'s existing
`SELECT` policy checks only `company_id`, never branch — a pre-existing
gap (not introduced by this milestone) that becomes directly relevant now
that this milestone explicitly requires the Timeline to be "branch
aware." This document assumes the recommended fix (an additive, nullable
`branch_id` column plus an updated `SELECT` policy, mirroring exactly how
`correlation_id`/`actor_id` were added in Milestone 2's foundation work —
old rows stay `NULL` and remain visible, new rows get real branch
scoping) is approved before Phase 3 begins. If it is not approved, Phase
3's implementation must instead rely entirely on "caller already resolved
access to the parent aggregate via its own RLS-scoped query" (the same
trust model `ActivitiesSection`/`ChecklistCard` already use) — weaker,
page-level-only enforcement rather than defense-in-depth at the data
layer. This document is written assuming the stronger fix; Phase 3 will
flag explicitly which model it actually ships with, based on what's
approved.

## 6. Indexing

No new index is required for the core read pattern — `(aggregate_id,
sequence_number)` already exists and already supports "every event for
one aggregate, in order" with an index-only scan. If the branch-scoping
fix (section 5) is approved, the existing `SELECT` policy's new
`branch_id` clause is checked against the row already fetched by the
`aggregate_id` index lookup — no additional index needed there either,
since the policy filters rows already narrowed to one aggregate, not a
company-wide scan.

## 7. Filtering

`getTimeline()` accepts an optional `eventTypes?: string[]` filter
(server-side, via an `.in("event_name", ...)` clause) — lets a future UI
offer "show only stage changes" style filtering without any schema
change, since it's just a `WHERE event_name = ANY(...)` addition to the
same query.

## 8. Rendering: the event registry (not a projection, a display concern only)

A single, small TypeScript mapping — `features/timeline/event-registry.ts`
— from `event_name` to a renderer:

```ts
type TimelineEventRenderer = {
  icon: LucideIcon;
  title: (payload: Record<string, unknown>) => string;
  description?: (payload: Record<string, unknown>) => string | null;
};

const EVENT_REGISTRY: Record<string, TimelineEventRenderer> = {
  LeadCreated: { icon: UserPlus, title: () => "Lead created" },
  OpportunityStageChanged: {
    icon: ArrowRight,
    title: (p) => `Stage changed: ${p.previous_status} -> ${p.new_status}`,
  },
  // ...
};

const DEFAULT_RENDERER: TimelineEventRenderer = {
  icon: Circle,
  title: (payload, eventName) => humanize(eventName), // "core.role_assigned" -> "Role Assigned", "SomeNewEvent" -> "Some New Event"
};
```

This is the mechanism that makes "future modules should only publish
events, Timeline must automatically display them" literally true: an
unregistered `event_name` still renders — generically, via
`DEFAULT_RENDERER` humanizing the event name and showing the raw payload
as key/value pairs — never a blank or broken row. Registering a custom
renderer is optional polish a module can add later, never a prerequisite
for its events to show up correctly.

This directly resolves Phase 1's naming-inconsistency finding (mixed
`PascalCase` vs `dotted.lowercase` event names): the humanizer function
handles both — splitting `PascalCase` on capital letters and
`dotted.lowercase` on dots/underscores, producing consistent
"Title Case" output either way.

## 9. The one Postgres function

Per this phase's own "generic, reusable, RLS-safe" requirements, and
matching this codebase's established pattern (every read in this app that
needs RLS enforcement plus a little server-side shaping goes through a
thin wrapper), Phase 3 will add exactly one new, narrowly-scoped
capability — not a new mutation, a read helper:

```sql
-- Illustrative signature only -- Phase 3 implements this.
create or replace function timeline.get_timeline_entries(
  p_aggregate_type text,
  p_aggregate_id   uuid,
  p_limit          int default 50,
  p_before_sequence bigint default null  -- cursor for pagination, see section 11
)
returns setof core.domain_events
language sql
security invoker
...
```

`SECURITY INVOKER` — this function adds no privilege beyond what the
caller's own RLS on `core.domain_events` already grants; it exists purely
to keep the pagination cursor logic (section 11) in one place rather than
duplicated across every TypeScript caller.

Whether this function is actually needed, or whether a plain
`.schema("core").from("domain_events").select(...)` Supabase call from
`features/timeline/queries.ts` is sufficient (the same direct-query
pattern `getLeadActivityHistory()`/`getOpportunityStageHistory()` already
use successfully) is a Phase 3 implementation decision, not a Phase 2
architectural commitment — both are RLS-safe by construction; the function
is only warranted if pagination cursor logic gets non-trivial enough to
be worth centralizing.

## 10. Replay strategy

There is no Timeline-specific replay mechanism, and none is needed — this
is a direct consequence of choosing Option A. "Replaying" a Timeline is
simply re-running the same `SELECT`; there is no separate state that can
drift from `core.domain_events` and therefore nothing to resynchronize.
This is different from (and should not be confused with) the Event Bus
dispatcher's own dead-letter replay (`core.replay_dead_letter_event()`,
Settings' `/settings/event-bus` screen) — that mechanism concerns
delivering an event to a subscriber that failed to process it; the
Timeline has no subscriber and nothing to fail. An event that's stuck in
the dead-letter queue (never successfully dispatched) is still visible on
the Timeline the moment it's written to `core.domain_events`, since the
Timeline reads the outbox table directly, not through the dispatcher.

## 11. Pagination

Cursor-based, not offset-based — consistent with how event streams are
conventionally paginated, and avoiding the classic "offset pagination
skips/duplicates rows when new events arrive between page loads"
correctness issue. The cursor is `sequence_number` (already unique per
aggregate, already indexed): `WHERE aggregate_id = $1 AND sequence_number
< $cursor ORDER BY sequence_number DESC LIMIT $pageSize`. A Timeline UI's
"Load more" button passes the oldest-so-far `sequence_number` back as the
next cursor — no `OFFSET`, no page-number arithmetic, no risk of a
skipped or duplicated event if new ones arrive mid-session.

## 12. Performance considerations

- Per-aggregate volume is naturally bounded. Even a very long-lived
  Opportunity accumulates, realistically, dozens of events over its
  lifetime — not thousands. The existing index makes this query
  effectively O(log n) to locate the aggregate's events plus O(page size)
  to return them, regardless of how large `core.domain_events` grows
  company-wide.
- No join is required for the base read — `core.domain_events` carries
  everything the Timeline needs (`actor_id`, `correlation_id`, `payload`)
  without joining to `core.users` for a display name; that resolution (an
  actor's name from their id) happens the same way `getAssignableUsers()`
  already does it elsewhere — a small, separate, already-RLS-scoped
  lookup, not folded into the Timeline query itself.
- No N+1 risk: one query per `<TimelineSection>` mount, identical to how
  `ActivitiesSection`/`ChecklistCard` already fetch their own single list
  in one round trip.

## 13. Extensibility — how a future module contributes without touching this engine

1. The module publishes events via `core.publish_domain_event()` with its
   own `aggregate_type` string (e.g., `'student'`, `'immigration_case'`,
   `'employee'`, `'partner'`) — exactly as every existing module already
   does. No Timeline code changes required for this step.
2. The module's own detail page renders `<TimelineSection
   aggregateType="student" aggregateId={student.id} />` — one line,
   copy-pasted from how Lead/Opportunity Detail already do it. No
   Timeline code changes required for this step either.
3. (Optional, purely cosmetic) the module adds entries to
   `EVENT_REGISTRY` (section 8) for its own event names, so they render
   with a custom icon/title instead of the generic humanized fallback.
   This is the only place a future module ever touches Timeline-owned
   code, and it's additive (new map entries), never a modification to
   existing entries or to `TimelineSection` itself.

This is the same three-step shape the Document Checklist Engine and
Activities Engine already established for their own "how a future module
adopts this" story — Timeline follows the identical pattern, not a new
one.

## 14. Open question carried into Phase 3

The `branch_id` fix (section 5) needs an explicit go/no-go before
implementation begins, since it's the one piece of this design that
touches `core.domain_events` itself rather than being purely additive
read/UI code. Everything else in this document requires zero Event Bus
changes and is safe to implement regardless of that decision.
