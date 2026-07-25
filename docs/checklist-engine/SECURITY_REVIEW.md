# Document Checklist Engine — Security Review

**Scope**: `documents` schema only (tables, functions, RLS policies,
grants) plus the two integration points into it
(`immigration.handle_contract_signed()`, `education.handle_contract_signed()`).
Conducted as a dedicated production-readiness pass before extending the
engine to HR/Finance/Partnership or building the SDK/observability layer.

**Method**: every finding below marked "Confirmed" was reproduced live
against a real PostgreSQL 16 instance with real RLS policies and real
role-switching (`SET ROLE authenticated; SET request.jwt.claim.sub = ...`)
— not inferred from reading code alone. Two real bugs were found and
fixed during this review; both are documented in full below with the
exact reproduction steps, not just the conclusion.

---

## 1. SECURITY

### 1.1 SECURITY DEFINER usage — reviewed, correct by design

| Function | DEFINER? | Why |
|---|---|---|
| `create_checklist_instance` | Yes | Must bypass RLS to INSERT into `checklist_instances`/`checklist_instance_items` on behalf of a trusted caller (a module's own event handler) that has already validated its own tenant context. |
| `send_overdue_reminders` | Yes | Must read across ALL companies' data by design (it's a global scheduled job, not a per-tenant action). |
| `upload_checklist_document`, `verify_checklist_item`, `reject_checklist_item`, `record_ai_verification` | No (INVOKER) | These run as the calling end-user; RLS + an explicit internal permission check are both meant to apply to the real caller, so `INVOKER` is correct. |
| `clone_checklist_template`, `activate_checklist_template` | No (INVOKER) | Same reasoning — these are real end-user Settings actions; RLS + `documents.checklist.manage_templates` check both apply to the real caller. |

**Conclusion**: every `SECURITY DEFINER` function in this schema has a
specific, correct reason for bypassing RLS. The risk isn't in using
`DEFINER` — it's in *which role can call it*, covered next.

### 1.2 Function grants — CRITICAL FINDING, fixed

**`documents.create_checklist_instance()` and
`documents.send_overdue_reminders()` were both callable by `authenticated`
end-users, despite being intended as internal-only (`service_role`-gated)
functions.** PostgreSQL grants `EXECUTE` to `PUBLIC` by default on
function creation unless explicitly revoked; migration `00000000000044`
went further and explicitly granted `create_checklist_instance()` directly
to `authenticated` as well. Neither function was ever revoked from either.

**Exploit reproduced live**: a real, legitimately-authenticated
`sales_consultant` user (their own valid login) called
`create_checklist_instance()` directly via RPC, passing a **different,
real company's** `company_id`/`branch_id` (values obtainable by guessing,
enumeration, or a leak elsewhere in a real deployment) and successfully
created a `documents.checklist_instances` row under that other company —
a company the attacker has no legitimate relationship to whatsoever. This
is a genuine cross-tenant data-isolation breach: the function is
`SECURITY DEFINER`, so its own `INSERT` bypasses the RLS policies that
would otherwise have caught this, and it performs no tenant validation of
its own.

**Fixed in migration `00000000000053`**:
```sql
revoke all on function documents.create_checklist_instance(...) from public;
revoke all on function documents.create_checklist_instance(...) from authenticated;
grant execute on function documents.create_checklist_instance(...) to service_role;
-- identical treatment for send_overdue_reminders()
```

**Verified after the fix**: the same exploit attempt now fails with
`permission denied for function create_checklist_instance`; the
legitimate internal path (Immigration/Education's own handlers, running
under `service_role`) continues to work unchanged, confirmed by re-running
a full real `ContractSigned` -> checklist-auto-creation flow end-to-end
after the fix.

**A second, related finding while writing the fix**: `core.handle_new_auth_user()`
(the `on_auth_user_created` trigger function, unrelated to this schema but
found during the same grant audit) had the identical PUBLIC-default gap.
Its `trigger` return type happens to make it non-exploitable via a direct
`SELECT` call, but it was locked down for defense-in-depth anyway — an
API contract should say what it means, not rely on an incidental
type-system side effect to stay safe.

**Process fix**: `API_CONTRACT.md`'s backward-compatibility rule #7 now
requires every new function's grants to be audited against "does it
self-validate, or does it need to be Internal?" *in the same migration
that creates it* — not discovered later, the way this one was.

### 1.3 Tenant isolation — now correctly enforced

Every RLS-covered table (`checklist_templates`, `checklist_instances`,
`checklist_instance_items` via its parent join, `uploaded_files` via its
parent join) checks `company_id = core.current_company_id()` (plus branch
scoping) in every SELECT/INSERT/UPDATE policy. The one place tenant
isolation was NOT enforced was precisely the `SECURITY DEFINER` function
gap in 1.2 above, since RLS doesn't apply to `DEFINER` functions' own
queries at all — closing the grant gap was the actual fix, not adding more
RLS (RLS was never the missing layer; the missing layer was "who's even
allowed to reach a function that doesn't have RLS applied to it").

### 1.4 RLS bypass — inventoried, all justified

Only the two `SECURITY DEFINER` functions in 1.1 bypass RLS. Both are now
restricted to `service_role` only (1.2). No other bypass exists in this
schema.

### 1.5 Search path safety — clean

Every one of the 8 functions in the `documents` schema has an explicit
`SET search_path = documents, core, public` (verified directly against
`pg_proc.proconfig` for all 8, not assumed). This closes the classic
`SECURITY DEFINER` search-path-hijacking attack, where a malicious user
could otherwise create a same-named object earlier in an unqualified
search path to have it silently substituted for the real one.

### 1.6 SQL injection / 1.7 Dynamic SQL — none present

Grepped every migration file that creates or modifies a `documents.*`
function for `EXECUTE`/`format(`: zero matches. Every query in this schema
is static SQL with plpgsql variable binding (parameterized inherently by
the language, not string-concatenated) — there is no dynamic SQL surface
in this engine at all, and therefore no SQL injection vector.

### 1.8 Privilege escalation — none found

Reviewed whether any Public function could be used to act outside its
declared scope: `clone_checklist_template`/`activate_checklist_template`
both re-check `documents.checklist.manage_templates` internally (not just
relying on RLS), and neither takes a `company_id` parameter at all — they
operate only on templates the RLS layer already scoped to the caller's own
company via the `checklist_templates_select`-equivalent visibility. No
path exists for a Settings-permission holder to affect another company's
templates.

### 1.9 Public RPC surface — final list

See `API_CONTRACT.md` for the authoritative, permission-annotated list.
Six Public functions, two Internal (both now correctly `service_role`-only
per 1.2).

### 1.10 Auditability — partial, known gap

Every table carries `created_by`/`updated_by`/`updated_at`, giving a
"who touched this row last" trail, but there is **no append-only audit
log** (`core.audit_logs`, already established elsewhere in this codebase)
wired up for Checklist Engine mutations. This means intermediate state
history is lost — e.g., if an item goes
`uploaded -> rejected -> uploaded -> verified`, the rejection's reason and
who issued it are gone once the item is re-uploaded and verified (the
row only ever holds its current values). This is a real, but non-urgent,
gap: it is a completeness/observability concern, not an active
vulnerability (no privilege escalation or data leak results from its
absence). **Recommendation**: address as part of the (currently paused)
observability workstream, likely via structured logging with correlation
IDs feeding a durable audit trail, rather than as a standalone security
fix.

---

## 2. EVENT SAFETY

### 2.1 Duplicate delivery — handled correctly, verified

Every module's `handle_contract_signed()` checks its own
`processed_events` table for `(event_id, subscriber_name)` before acting,
and `create_checklist_instance()` itself is independently idempotent via
`checklist_instances`' `unique(owner_type, owner_id)` constraint (verified
in an earlier round: calling it twice for the same owner returns the
existing instance, never a duplicate).

### 2.2 Replay attacks — not applicable in the current trust model

Events are only ever processed by `service_role` (the Event Bus
dispatcher), never triggered by end-user input directly. There is no path
for an external actor to "replay" an event maliciously without already
having `service_role` credentials, at which point they have far broader
access than replaying one event would grant. Not a distinguished risk for
this engine specifically.

### 2.3 Event ordering — not a concern for this engine specifically

`create_checklist_instance()` depends only on the single `ContractSigned`
event's own self-contained payload, never on relative ordering against any
other event. There is no scenario within this engine where processing
events out of order changes the outcome.

### 2.4 Race conditions / concurrent uploads / optimistic locking

### CRITICAL FINDING: concurrent verification could silently prevent completion — fixed

**Reproduced live** with two genuinely concurrent database sessions: two
staff members (or one staff member with two browser tabs) verifying the
last two required documents of the same checklist instance at nearly the
same moment. Under `READ COMMITTED` isolation, each transaction's "count
remaining required items" check cannot see the other's still-uncommitted
`UPDATE` — so **both** transactions independently observed "1 remaining"
and neither triggered completion, even though the data was fully verified
the moment both committed. Since no further `uploaded` items exist to
trigger another `verify_checklist_item()` call afterward, the instance
would be **permanently stuck at `in_progress`**, and `ChecklistCompleted`
would silently never publish.

**Fixed in migration `00000000000054`**: `verify_checklist_item()` now
acquires `SELECT ... FOR UPDATE` on the `checklist_instances` row itself
before counting remaining required items. This serializes the
completion-check per instance — a concurrent call for a different item of
the same instance now blocks at this point until the first transaction
commits, after which its own count correctly reflects the up-to-date
state. Locks are per-instance-row, so unrelated checklists see zero added
contention.

**Verified after the fix**: re-ran the identical two-session concurrent
test using the real `verify_checklist_item()` function (not a manual
simulation) — the instance correctly reached `completed`, and **exactly
one** `ChecklistCompleted` event was published (not zero, not two).
Sequential (non-concurrent) verification was also re-tested as a
regression check and continues to work identically, including the
existing guard against double-verifying the same item.

**Concurrent uploads to the same item**: `upload_checklist_document()`'s
version numbering (`max(version) + 1`) has a narrower theoretical race — two
truly simultaneous uploads to the same item could both compute the same
next-version number, but the table's own
`unique(checklist_instance_item_id, version)` constraint means the second
transaction to commit gets a clean constraint-violation error rather than
silently overwriting or duplicating data. This is a real but low-severity
gap (an ugly error surfaces to the second uploader instead of a graceful
retry) rather than a correctness or security issue — realistic
document-upload UX (one person uploading one file at a time) makes true
concurrent uploads to the identical item rare. **Recommendation**: worth a
friendlier retry-on-conflict in a future round, not urgent.

**Optimistic locking**: not implemented anywhere in this engine, and not
needed beyond the one place it mattered (2.4's fix) — every other mutation
in this schema is a single-row, single-field transition with its own
`WHERE status = '<expected>'` guard already acting as an implicit
compare-and-swap. The instance-level completion check was the one place a
multi-row check-then-act sequence existed without an equivalent guard, and
that's exactly what 2.4's fix addresses.

---

## 3. DATABASE

### 3.1 Missing indexes

The "remaining required items" query (`checklist_instance_id = X AND
is_required AND status <> 'verified'`) has supporting single-column
indexes on `checklist_instance_id` and on `status` separately, but no
composite index. At the expected scale (a handful to a few dozen items
per instance), Postgres can satisfy this efficiently via the
`checklist_instance_id` index alone, filtering the small remaining set in
memory — not a concern today. **Recommendation**: if a future company
configures templates with hundreds of items (unlikely, but not
impossible), add `CREATE INDEX ON checklist_instance_items
(checklist_instance_id, is_required, status)`.

### 3.2 Sequential scans

Not observable at this sandbox's data volume (a handful of test rows) —
`EXPLAIN` on the completion-check query does not exercise a realistic
production-sized index decision at this scale. Flagged as a
"revisit under real production data volume" item, not a current issue.

### 3.3 FK strategy — correct, intentional

No foreign keys cross schema boundaries (by design — the polymorphic
`owner_type`/`owner_id` pattern, documented in `ARCHITECTURE.md` section 1).
Within the `documents` schema itself, all FKs (`checklist_template_items
-> checklist_templates`, `checklist_instance_items -> checklist_instances`,
`uploaded_files -> checklist_instance_items`) are `ON DELETE CASCADE`
where appropriate (child records) and correctly enforce referential
integrity within the schema's own boundary.

### 3.4 Deadlock risk

The concurrency fix (2.4) introduces a `SELECT ... FOR UPDATE` on
`checklist_instances`. Reviewed for deadlock potential: every code path
that could lock this row does so in the same order relative to other locks
it might hold (it locks the `checklist_instance_items` row via its earlier
`UPDATE` first, then the `checklist_instances` row) — since both
concurrent transactions follow this identical order (item row, then
instance row), no circular wait is possible. No other function in this
schema acquires more than one row lock in a way that could conflict with
this ordering.

### 3.5 Transaction boundaries

Every engine function is a single plpgsql call, which Postgres treats as
one implicit transaction unless the caller wraps it in a larger one (as
`immigration.handle_contract_signed()` does when it calls
`create_checklist_instance()` as one step of its own larger transaction).
This means a failure inside `create_checklist_instance()` (e.g., a
constraint violation while copying items) rolls back not just the
checklist creation but the ENTIRE calling transaction — including the
Case/Student record the calling module had just created. See
`PRODUCTION_READINESS.md` section 5 for the failure-recovery implications
of this coupling.

---

## 4. PERFORMANCE

- **Large checklist instances**: no architectural limit; more items just
  means more rows. Not a concern at any realistic template size.
- **Thousands of uploads**: `uploaded_files` stores only metadata (actual
  bytes live in Supabase Storage) — metadata row growth is cheap and
  linear. No archival/cleanup strategy exists for old versions, which is
  an acceptable gap given versions are meant to be retained permanently
  (the "never overwrite" design is intentional, not an oversight).
- **Pagination**: `getTemplateFamilies()` and `getChecklistForOwner()`
  both load their full result set with no `LIMIT`/pagination. For
  `getChecklistForOwner()` this is correct (one checklist's items are
  naturally bounded, never meant to be paginated). For
  `getTemplateFamilies()`, a company accumulating many templates and
  versions over years could eventually want pagination — not urgent at
  current expected scale, worth revisiting if the Templates list page
  becomes slow in practice.
- **JSONB indexes**: `checklist_templates.criteria` has a `GIN` index
  (migration `00000000000042`), correctly supporting the `<@` containment
  operator `create_checklist_instance()`'s matching query uses.
- **VACUUM implications**: soft-deleted rows (`deleted_at`) persist and
  still require `VACUUM` to visit them — this is a codebase-wide
  characteristic (every module uses the same soft-delete pattern), not
  specific to this engine, and not something this review changes.

---

## 5. FAILURE RECOVERY

See `PRODUCTION_READINESS.md` section 5 for the full treatment (partial
failures, retry safety, compensation, poison events, dead-letter
handling) — that document is where this review's conclusions translate
into an operational readiness verdict.

---

## 6. API CONTRACT — verified against this review's findings

`API_CONTRACT.md` was written and then **actively used** during this
review to classify every function; the review itself found the two
functions whose actual grants didn't match their intended classification,
and both are now fixed and correctly reflect their documented category.
Every Public function has its own explicit internal permission check (not
relying on RLS alone for orchestration logic) — see `API_CONTRACT.md`'s
"Public functions" section for the specific permission each one checks.

---

## Summary of fixes applied during this review

| # | Finding | Severity | Fixed in |
|---|---|---|---|
| 1 | Cross-tenant data creation via unrestricted `create_checklist_instance()` | Critical | migration `00000000000053` |
| 2 | Global cross-tenant notification spam via unrestricted `send_overdue_reminders()` | Critical | migration `00000000000053` |
| 3 | `core.handle_new_auth_user()` grant hardening (defense-in-depth, not independently exploitable) | Low | migration `00000000000053` |
| 4 | Concurrent verification could silently strand an instance at `in_progress` forever | Critical | migration `00000000000054` |

**No other Critical or High findings.** Items 3.1, 3.2, 4 (pagination),
and 1.10 (audit log) are documented as known, non-blocking gaps with
explicit recommendations, not defects requiring an immediate fix.
