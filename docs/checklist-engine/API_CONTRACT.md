# Document Checklist Engine (SRS-026) — Public API Contract

**Status: FROZEN as of migration `00000000000053`.** This document is the
single source of truth for what is public, stable API versus internal
implementation detail in the `documents` schema. Any change to a function
listed here as **Public** must follow the backward-compatibility rules in
this document. Functions listed as **Internal** may change shape at any
time without notice to consumers, because there are no external consumers
of them by contract — only the Event Bus dispatcher and other modules'
own `SECURITY DEFINER` handlers call them, and both of those live in this
same repository and get updated in lockstep with any internal change.

This contract covers the **engine** (`documents.checklist_templates`,
`checklist_template_items`, `checklist_instances`, `checklist_instance_items`,
`uploaded_files`, and the functions operating on them). It does not cover
any individual module's own `handle_contract_signed()` — those belong to
their own module (`crm`, `finance`, `education`, `immigration`) and are
documented by that module, not by this engine.

## Why this document exists

While writing it, classifying every function as Public or Internal
surfaced a real bug: `documents.create_checklist_instance()` and
`documents.send_overdue_reminders()` were both intended to be
internal-only, but neither had ever had `authenticated`'s `EXECUTE`
privilege actually revoked (migrations `00000000000044`/`00000000000047`'s
grants only ever *added* `service_role`, never removed the default/explicit
grant to `authenticated`). A live exploit was reproduced against this
sandbox: a legitimately-authenticated user, using their own real login,
called `create_checklist_instance()` directly with a **different
company's** real `company_id`/`branch_id` and successfully created a row
under that other tenant — because the function is `SECURITY DEFINER`
(so its own INSERT bypasses RLS by design) and never validated the tenant
itself. Fixed in migration `00000000000053`, which is also what this
document's "Internal" classification below now actually enforces at the
database grant level, not just in prose.

**The lesson, stated as a rule for everything below**: *"Internal" is not
a documentation label — it is enforced by `REVOKE ... FROM PUBLIC` and
`REVOKE ... FROM authenticated`, explicitly, for every function that
carries no internal tenant/permission check of its own.* A function is
only safe to leave `authenticated`-callable if either (a) it validates the
caller's own permission and scope itself (like every Public function
below does), or (b) it is truly internal and has both grants explicitly
revoked (like every Internal function below now does).

---

## Public functions

Callable by `authenticated` (subject to each function's own internal
permission check — RLS alone is not sufficient for orchestration
functions; see each one's own explicit check). These are the stable,
documented integration points for anyone building UI or Server Actions
against the Checklist Engine.

### `documents.upload_checklist_document(p_checklist_instance_item_id uuid, p_storage_path text, p_original_filename text, p_mime_type text, p_size_bytes bigint) returns uuid`

Records a new versioned upload against a checklist item and marks the item
`uploaded`. Requires `documents.checklist.upload`. Returns the new
`uploaded_files.id`.

**Stability guarantee**: parameter order and meaning are frozen. A future
version may ADD an optional parameter with a default value (backward
compatible); it will never remove, reorder, or repurpose an existing one.

### `documents.verify_checklist_item(p_checklist_instance_item_id uuid) returns void`

Marks an item `verified`. Requires `documents.checklist.verify`. If this
was the last required item in its instance, atomically marks the instance
`completed` and publishes `ChecklistCompleted` (see EVENT_FLOW.md).

**Stability guarantee**: the "verifying the last required item completes
the instance and publishes ChecklistCompleted" behavior is part of the
contract, not an implementation detail — any consumer relying on this
event may do so with confidence it will keep firing under these exact
conditions.

### `documents.reject_checklist_item(p_checklist_instance_item_id uuid, p_reason text) returns void`

Marks an item `rejected`. Requires `documents.checklist.verify` and a
non-empty `p_reason`.

### `documents.record_ai_verification(p_uploaded_file_id uuid, p_status text, p_notes text) returns void`

Writes AI verification metadata (`p_status` must be one of
`looks_correct`, `flagged`, `not_applicable`) onto an uploaded file row.
**Never** changes the item's own human-facing `status` — see
STATE_MACHINE.md. Requires no special permission beyond the existing
`uploaded_files_update` RLS policy (any authenticated user who can see
the file may record an AI opinion on it — the human decision remains a
separate, gated step via `verify_checklist_item`/`reject_checklist_item`).

### `documents.clone_checklist_template(p_source_template_id uuid, p_new_name text default null) returns uuid`

Creates a new draft template (`is_active = false`) copying every item
from the source. `p_new_name = null` clones within the same family
(a new version); a non-null name forks into a brand-new family. Requires
`documents.checklist.manage_templates`.

### `documents.activate_checklist_template(p_template_id uuid) returns void`

Activates a template, atomically deactivating every other template in the
same `(company_id, module, name)` family first. Requires
`documents.checklist.manage_templates`.

**Stability guarantee**: "exactly one active version per family" is part
of the contract. `create_checklist_instance()`'s matching behavior
depends on this invariant always holding.

---

## Internal functions

**Not part of the public contract.** `EXECUTE` is granted only to
`service_role`, enforced by explicit `REVOKE ... FROM PUBLIC` and
`REVOKE ... FROM authenticated` (migration `00000000000053`). No
application code in this repository calls these via the client SDK or a
Server Action — only the Event Bus dispatcher (a trusted, service-role
context) and other modules' own `SECURITY DEFINER` handlers call them,
and both are updated in lockstep with this repository, not as external
consumers.

### `documents.create_checklist_instance(p_module text, p_owner_type text, p_owner_id uuid, p_company_id uuid, p_branch_id uuid, p_criteria jsonb, p_assigned_to uuid default null) returns uuid`

The auto-generation entry point. Idempotent (one instance per
`(owner_type, owner_id)`). Picks the most-specific active template whose
`criteria` is a jsonb subset of `p_criteria`; returns `NULL` if none
match.

**Why internal, not public**: it takes `p_company_id`/`p_branch_id` as
raw parameters with no validation that they match the caller's own
tenant — safe only because its only callers are already-trusted,
service-role-gated contexts that construct these values from a payload
they've already validated (e.g., the `ContractSigned` event), never from
unvalidated end-user input.

**If a future module needs this from a genuinely different trust
context** (e.g., a client-facing "start my own checklist" self-service
flow), the correct approach is a NEW public wrapper function that derives
`company_id`/`branch_id` from `core.current_company_id()`/
`current_branch_id()` itself, rather than loosening this function's own
grants.

### `documents.send_overdue_reminders() returns int`

Batches one notification per assigned user with overdue items, across
**all companies** (no tenant filter — by design, since it's meant to run
once globally on a schedule, not per-tenant on demand). This is precisely
why it must never be `authenticated`-callable: any signed-in user
triggering it would generate notifications for every company in the
database, not just their own.

**Intended caller**: a scheduled job (e.g., `pg_cron` or an external
scheduler hitting a service-role-authenticated endpoint) — not yet wired
to an actual schedule in this codebase (see the main README's "reviewed,
not yet run on a schedule" note, same category as the Event Bus
dispatcher itself).

---

## Backward compatibility rules

1. **Never remove or reorder a parameter** on a Public function. Adding a
   new parameter is allowed only with a `DEFAULT` value, so existing
   callers keep working unchanged.
2. **Never change the meaning of an existing status value** in any state
   machine column (`checklist_instances.status`,
   `checklist_instance_items.status`, `uploaded_files.ai_verification_status`).
   Adding a new value to a `CHECK` constraint is allowed; repurposing an
   existing one is not — see STATE_MACHINE.md for the frozen set.
3. **Never change what `ChecklistCompleted` means** (see EVENT_FLOW.md) —
   it will always mean "every required item in this instance is
   `verified`," published exactly once per instance, non-repeatable.
4. **`documents.checklist_templates`/`checklist_template_items` schema is
   frozen for this round** — no new columns without an explicit migration
   and an update to this document in the same change.
5. **Any function moving from Internal to Public** (or vice versa) is a
   breaking change to this contract and must be called out explicitly in
   this document's own revision, not just in a migration's comment.
6. **A Postgres function signature change is never "just an
   implementation detail"** for a Public function — `CREATE OR REPLACE
   FUNCTION` with a different parameter list creates a NEW overload
   rather than replacing the old one (as this codebase has already hit
   twice — migrations 048 and 052's `p_assigned_to` additions both
   required an explicit `DROP FUNCTION` of the old signature first). Any
   signature change to a function in this document must include the
   matching `DROP FUNCTION IF EXISTS` for the prior signature in the same
   migration.
7. **Every new function added to this schema must have its grants
   audited against this document before merging** — specifically: does it
   validate its own caller's tenant/permission, or does it rely on RLS?
   If the latter, it must be `SECURITY INVOKER`, not `DEFINER`. If it must
   be `DEFINER` (bypassing RLS by design) and has no internal check of its
   own, it belongs in the Internal section with both `REVOKE` statements
   present in the SAME migration that creates it — not added later. This
   rule exists because of the exact gap this document's own writing
   found.

## Versioning

This is v1 of the contract, effective migration `00000000000053`. Future
breaking changes should introduce a new document revision here (not
silently edit this one) so consumers can see what changed and when.
