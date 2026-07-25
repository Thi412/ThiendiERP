# Document Checklist Engine — Architecture

Companion to `API_CONTRACT.md` (the frozen public/internal function
list) and `STATE_MACHINE.md` (every status field's legal transitions).
This document covers structure and flow: what owns what, what calls what,
and in what order.

## 1. Design principle: a shared Core service, not a peer module

Per `PROJECT_DOCUMENTATION.md` §6, Document Management (SRS-025) was
always meant to be a shared Core service every business module calls
into — never a peer module that reacts to other modules' events on equal
footing. The Checklist Engine is that principle applied concretely:

- It owns exactly one schema (`documents`), with no cross-schema foreign
  keys pointing INTO it from CRM/Finance/Education/Immigration, and none
  pointing OUT to them either. The link is a polymorphic
  `(owner_type, owner_id)` pair the calling module supplies and is
  responsible for interpreting.
- It is *called into* by other modules' own trusted handlers
  (`immigration.handle_contract_signed()`,
  `education.handle_contract_signed()`), not the other way around. The
  engine never queries `crm.*`, `immigration.*`, or `education.*` tables
  directly — every piece of context it needs (`company_id`, `branch_id`,
  `assigned_to`, line item `criteria`) is passed in as a parameter by the
  caller, who is responsible for having validated it first.

This is why `documents.create_checklist_instance()` is `SECURITY DEFINER`
with no internal tenant check of its own (see `API_CONTRACT.md`'s
"Internal functions" section) — it trusts its callers completely, and is
therefore restricted at the grant level to only the callers that have
earned that trust (`service_role`), not exposed to arbitrary end users.

## 2. Database ownership

| Table | Owned by | Written by |
|---|---|---|
| `documents.checklist_templates` | Document Management | Settings UI (`documents.checklist.manage_templates` permission), via direct INSERT/UPDATE or `clone_checklist_template()`/`activate_checklist_template()` |
| `documents.checklist_template_items` | Document Management | Same as above |
| `documents.checklist_instances` | Document Management | `create_checklist_instance()` only (INSERT); `verify_checklist_item()` (UPDATE, to `completed`) |
| `documents.checklist_instance_items` | Document Management | `create_checklist_instance()` (INSERT, copied from template); `upload_checklist_document()`/`verify_checklist_item()`/`reject_checklist_item()` (UPDATE) |
| `documents.uploaded_files` | Document Management | `upload_checklist_document()` (INSERT); `record_ai_verification()` (UPDATE, AI fields only) |

No other schema's migrations reference `documents.*` tables directly.
The only cross-schema coupling is at the **call** level
(`perform documents.create_checklist_instance(...)` from inside
Immigration's and Education's own functions) and the **event payload**
level (`ContractSigned`'s `line_items`/`assigned_to`/`company_id`/
`branch_id` fields, which the Checklist Engine's callers read and pass
through — the engine itself never touches `core.domain_events` or any
CRM table).

## 3. Sequence: auto-generation (the "Workflow integration" path)

```mermaid
sequenceDiagram
    participant CRM as crm.mark_contract_signed()
    participant Bus as Event Bus dispatcher
    participant Imm as immigration.handle_contract_signed()
    participant Doc as documents.create_checklist_instance()
    participant DB as documents.* tables

    CRM->>CRM: INSERT core.domain_events (ContractSigned)
    Note over Bus: polls core.domain_events on a schedule
    Bus->>Imm: rpc("handle_contract_signed", payload)
    Imm->>Imm: filter line_items for product_type='immigration'
    Imm->>Imm: INSERT immigration.cases
    Imm->>Doc: perform create_checklist_instance(module, owner_type, owner_id=case.id, company_id, branch_id, criteria, assigned_to)
    Doc->>DB: SELECT best-matching active template
    alt template found
        Doc->>DB: INSERT checklist_instances
        Doc->>DB: INSERT checklist_instance_items (copied from template)
        Doc-->>Imm: instance_id
    else no template configured
        Doc-->>Imm: NULL (no-op, correct behavior)
    end
    Imm->>Imm: INSERT immigration.processed_events (idempotency mark)
    Imm-->>Bus: (implicit success)
```

Education's own sequence (`education.handle_contract_signed()`) is
identical in shape — same caller pattern, same single call into
`create_checklist_instance()`, different owning table
(`education.students` instead of `immigration.cases`). See
`INTEGRATION_GUIDE.md` for the exact steps to add a third module here.

## 4. Sequence: human review (Upload -> Verify -> Complete)

```mermaid
sequenceDiagram
    actor User as Staff member
    participant UI as ChecklistCard (browser)
    participant Storage as Supabase Storage
    participant Doc as documents.* functions
    participant DB as documents.* tables
    participant Bus as core.domain_events

    User->>UI: selects a file
    UI->>Storage: upload bytes directly (browser client)
    Storage-->>UI: storage_path
    UI->>Doc: rpc(upload_checklist_document, path, filename, ...)
    Doc->>DB: INSERT uploaded_files (version = max+1)
    Doc->>DB: UPDATE checklist_instance_items SET status='uploaded'
    Doc-->>UI: uploaded_files.id

    opt AI check (optional, human-initiated)
        UI->>Doc: via AI Gateway submitAIJob(...)
        Doc->>DB: UPDATE uploaded_files SET ai_verification_status
    end

    User->>UI: clicks Verify
    UI->>Doc: rpc(verify_checklist_item, item_id)
    Doc->>DB: UPDATE checklist_instance_items SET status='verified'
    Doc->>DB: SELECT remaining required items
    alt zero remaining required items
        Doc->>DB: UPDATE checklist_instances SET status='completed'
        Doc->>Bus: INSERT ChecklistCompleted event
    end
    Doc-->>UI: success
```

## 5. Event flow summary

**Inbound**: the engine does not subscribe to any event itself. It is
invoked by direct function call, always from inside another module's own
event handler (which subscribed to `ContractSigned` on the engine's
behalf, so to speak — the engine has no dispatcher registration of its
own).

**Outbound**: exactly one event, `ChecklistCompleted`
(`aggregate_type = 'checklist_instance'`), published by
`verify_checklist_item()` when the last required item is verified.
Payload: `{checklist_instance_id, module, owner_type, owner_id}`. No
subscriber exists for this event yet (see `README.md`'s SRS-026 "not
built yet" list) — it sits in `core.domain_events` exactly like any other
published, unconsumed event, following the same "left pending, not an
error" design as every other event in this codebase
(`supabase/functions/event-dispatcher/index.ts`'s documented behavior for
an event with no registered handler).

## 6. Why no engine-level abstraction beyond what already exists

See the README's "abstraction assessment" (Education integration round)
for the full reasoning. Summary: `create_checklist_instance()` needed
zero changes across two structurally different consumers (Immigration,
Education) — that is the architecture already doing its job. The
remaining ~3-line duplication in each module's own handler (add
`p_assigned_to`, call the engine once) is appropriately-sized, not
premature-abstraction territory, until a third module confirms the same
shape.
