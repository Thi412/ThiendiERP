# Document Checklist Engine — Integration Guide

**"How to add a new Checklist consumer."** Written for the next engineer
wiring HR, Finance, or Partnership (deliberately paused per this round's
stabilization objective — see `ARCHITECTURE_REVIEW.md` for why now is the
right time to write this down instead of doing it). Follow this exactly;
it is the same recipe Immigration (migration `00000000000048`) and
Education (migration `00000000000052`) already used, verified identical
in shape both times.

## Prerequisites

- Your module has its own `ContractSigned` subscriber already (i.e., its
  own `handle_contract_signed()` function, registered in the Event Bus
  dispatcher's `ContractSigned` array — `supabase/functions/event-dispatcher/index.ts`).
  If you don't have this yet, that's a separate, larger task; this guide
  assumes it already exists (as Immigration's and Education's already did
  before either integrated the Checklist Engine).
- Decide your `owner_type` string (e.g., `hr_onboarding_case`,
  `finance_case`, `partnership_agreement`) and what your module's own
  primary key will be as `owner_id`. This must be unique to your module —
  the engine enforces one checklist instance per `(owner_type, owner_id)`
  pair globally, not per module, so don't reuse another module's
  `owner_type` string.

## Steps

### 1. Add `p_assigned_to` to your handler's signature

```sql
drop function if exists yourmodule.handle_contract_signed(uuid, uuid, uuid, uuid, uuid, jsonb, text, text, text);

create or replace function yourmodule.handle_contract_signed(
  p_event_id       uuid,
  p_contract_id    uuid,
  p_opportunity_id uuid,
  p_company_id     uuid,
  p_branch_id      uuid,
  p_line_items     jsonb,
  p_customer_name  text,
  p_customer_email text,
  p_customer_phone text,
  p_assigned_to    uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = yourmodule, documents, core, public
as $$
...
```

The `drop function if exists` for the OLD signature is required — see
`API_CONTRACT.md`'s backward-compatibility rule #6. Don't skip it; a
forgotten `DROP` leaves a dead duplicate overload in the database.

### 2. Call `create_checklist_instance()` once, after creating your owning record

Place this call in the same spot Immigration and Education both do: right
after the `INSERT` that creates your module's own record (the Case,
Enrollment, or equivalent), before marking the event processed.

```sql
perform documents.create_checklist_instance(
  'yourmodule',
  'your_owner_type',
  v_your_record_id,
  p_company_id,
  p_branch_id,
  '{}'::jsonb,
  p_assigned_to
);
```

The module string must match a value already in
`checklist_templates.module`'s `CHECK` constraint — currently
`education`, `immigration`, `hr`, `finance`, `partnership`. Do not check
the return value for anything beyond logging/debugging — a `NULL` return
(no matching template configured yet) is a normal, valid outcome, not an
error condition your handler needs to branch on.

### 3. Update the Event Bus dispatcher's TypeScript entry

In `supabase/functions/event-dispatcher/index.ts`, your module's existing
`ContractSigned` subscriber entry needs `assigned_to` added to its payload
type and RPC call, exactly like Finance/Education/Immigration's entries
already have:

```typescript
const payload = event.payload as {
  // ...your existing fields...
  assigned_to?: string;
};

const { error } = await supabase.schema("yourmodule").rpc("handle_contract_signed", {
  // ...your existing params...
  p_assigned_to: payload.assigned_to ?? null,
});
```

*(If a third module needs this, this is also the trigger point for the
TypeScript refactor `ARCHITECTURE.md` section 6 and the README's
abstraction assessment both flag as worth doing then — a small
`createContractSignedSubscriber()` factory wrapping this repeated shape.
Not required before that third occurrence.)*

### 4. (Optional) Enrich the criteria your module passes

Immigration and Education both pass `'{}'::jsonb` today because neither
module's schema yet captures matchable context (a destination country, a
program type). If your module DOES have such a field on the record you
just created, pass it as the criteria object instead of an empty one —
this is how a company would configure module/program-specific templates
for you, using the exact same Criteria Builder UI
(`/settings/checklist-templates`) that already exists. No engine change
needed for this — `create_checklist_instance()`'s matching logic already
handles arbitrary jsonb keys.

### 5. Add a permission-gated read query + UI card (optional, if your module has a detail page)

Follow `features/documents/queries.ts`'s `getChecklistForOwner(ownerType,
ownerId)` — already generic, no changes needed — and render
`components/documents/checklist-card.tsx` wherever your module's own
detail page shows its record. See how Immigration Case and Education
Student detail sections do this on the Opportunity Detail page
(`src/app/(app)/crm/opportunities/[id]/page.tsx`) for the exact pattern.

### 6. Verify against real Postgres before considering it done

At minimum, reproduce Education's own verification (see the README's
"Education integration, verified against real Postgres" table): a full
real `ContractSigned` flow ending in your module creating its record, the
Checklist Engine auto-creating the correct instance with the correct
`assigned_to`, and a direct check that no *other* module's existing
checklist instances were affected. Do not skip the "other modules
unaffected" check — it's the one that actually proves reuse rather than
just "my new code ran once."

## What you should NOT need to do

- No new `documents.*` table or column.
- No new `documents.*` function.
- No new RLS policy on any `documents.*` table.
- No new permission (reuse `documents.checklist.view` / `.upload` /
  `.verify` / `.manage_templates` — seed them onto your module's own
  relevant roles the same way migration `00000000000045` seeded them onto
  `visa_officer`/`teacher`/`hr`).

If you find yourself needing any of the above, stop and reconsider whether
the engine actually needs to change — re-read `ARCHITECTURE.md` section 6
and this round's abstraction assessment first. Two consumers integrated
with zero engine changes; a third needing a schema change would be a
genuine signal worth escalating, not just implementing.
