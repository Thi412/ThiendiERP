# Document Checklist Engine — State Machines

Three independent state machines exist in this engine. None of them share
a status column or a `CHECK` constraint — treat each as its own frozen
set (per `API_CONTRACT.md`'s backward-compatibility rule #2).

## 1. `checklist_instances.status`

```mermaid
stateDiagram-v2
    [*] --> in_progress: create_checklist_instance()
    in_progress --> completed: verify_checklist_item() (last required item verified)
    in_progress --> cancelled: no function transitions here yet
    completed --> [*]
    cancelled --> [*]
```

- **Entered**: only by `create_checklist_instance()`, always as
  `in_progress`. There is no direct-create-as-completed path.
- **`in_progress -> completed`**: the ONLY automatic transition in this
  entire engine, driven by `verify_checklist_item()` when it detects zero
  remaining required items with status other than `verified`. This is a
  frozen contract behavior (`API_CONTRACT.md`).
- **`cancelled`**: exists in the `CHECK` constraint for future use (e.g., if
  the owning Case/Enrollment itself is cancelled) but no function
  transitions an instance here yet — schema-ahead-of-UI, the same pattern
  already used for Quotation/Contract's not-yet-wired statuses elsewhere
  in this codebase.
- **No transition out of `completed` or `cancelled`** exists. A completed
  checklist cannot be reopened by any current function.

## 2. `checklist_instance_items.status`

```mermaid
stateDiagram-v2
    [*] --> pending: create_checklist_instance() (copied from template)
    pending --> uploaded: upload_checklist_document()
    uploaded --> verified: verify_checklist_item()
    uploaded --> rejected: reject_checklist_item()
    rejected --> uploaded: upload_checklist_document() (re-upload)
    verified --> [*]
```

- **Entered**: only by `create_checklist_instance()`, always `pending`.
- **`pending -> uploaded`** and **`rejected -> uploaded`**: both handled by
  the SAME function, `upload_checklist_document()` — it does not check the
  item's current status before transitioning it, meaning a re-upload after
  rejection (or even a redundant upload while already `uploaded`) always
  succeeds and clears `rejected_reason`. This is intentional: uploading is
  never a privileged transition requiring a specific prior state, only a
  specific permission (`documents.checklist.upload`).
- **`uploaded -> verified`**: `verify_checklist_item()`. Guarded — will
  raise if the item is not currently `uploaded` (e.g., calling it twice, or
  on a `pending` item, both raise).
- **`uploaded -> rejected`**: `reject_checklist_item()`. Same guard —
  raises if not currently `uploaded`.
- **No transition out of `verified`** exists. A verified item cannot be
  un-verified or re-rejected by any current function — if a verified
  document turns out to be wrong, there is currently no function for that;
  see "Known gaps" in `ARCHITECTURE_REVIEW.md`.

## 3. `uploaded_files.ai_verification_status`

```mermaid
stateDiagram-v2
    [*] --> pending: upload_checklist_document()
    pending --> looks_correct: record_ai_verification()
    pending --> flagged: record_ai_verification()
    pending --> not_applicable: record_ai_verification()
    looks_correct --> flagged: record_ai_verification() (re-check allowed)
    flagged --> looks_correct: record_ai_verification() (re-check allowed)
```

- This state machine is **advisory only** and completely independent of
  `checklist_instance_items.status` — per `API_CONTRACT.md`, AI
  verification never touches the item's own human-facing status. A human
  can verify an item whose AI status is still `pending` or `flagged`; the
  UI surfaces the AI opinion but never gates the human action on it.
- Unlike the other two machines, **re-checking is unrestricted** — calling
  `record_ai_verification()` again on the same `uploaded_files` row simply
  overwrites the previous AI opinion. This is deliberate: an AI check is a
  cheap, repeatable, non-authoritative action, not a one-way state
  transition like a human verification.

## 4. Template family lifecycle (not a single-row state machine)

Templates don't have a single-row lifecycle — `is_active` only ever flips
`true`/`false` on any given row, but the *family* (every
`checklist_templates` row sharing `company_id`+`module`+`name`) has an
emergent lifecycle enforced by `activate_checklist_template()`:

```mermaid
stateDiagram-v2
    [*] --> draft: INSERT via createTemplateDraft action or clone_checklist_template()
    draft --> active: activate_checklist_template()
    active --> draft: deactivateTemplate() plain UPDATE
    active --> superseded: activate_checklist_template() called on a sibling
    superseded --> active: activate_checklist_template() called on this row again
```

- **Invariant enforced by `activate_checklist_template()`**: at most one
  `is_active = true` row per family at any time. No function currently
  enforces the reverse (there being NO active version) as invalid — a
  family can have zero active versions (e.g., right after
  `deactivateTemplate()`), which correctly means `create_checklist_instance()`
  finds no match for that family until someone re-activates one.
