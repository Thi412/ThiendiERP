# ADR-001: Document Storage Architecture — Option A (per-checklist-item file ownership)

**Status:** Accepted
**Date:** 2026-07-27
**Decision owner:** Product (Thiên Di ERP)

## Context

The Document Checklist Engine (SRS-026, frozen platform component) models
one `uploaded_files` row as belonging to exactly one
`checklist_instance_item`, which belongs to exactly one
`checklist_instance`, which belongs to exactly one owner (one Student, one
Immigration Case) — enforced today by two real constraints:

```sql
checklist_instances_owner_type_owner_id_key  UNIQUE (owner_type, owner_id)
uploaded_files_checklist_instance_item_id_version_key  UNIQUE (checklist_instance_item_id, version)
```

While building Documents Hub v1, the question was raised: should a single
physical document (e.g. one passport scan) be reusable across multiple
checklist items or owners — for example, a Student applying to programs
in both Canada and France, reusing the same passport upload for both
applications instead of uploading it twice?

## Decision

**Option A: no change to this architecture in v1.** Metadata that
describes the document itself (`country`, `expiry_date`, `issue_date`,
`tags`, OCR/AI-prep fields) lives on `documents.uploaded_files` exactly
where it already sits (migration 085/087), scoped 1:1 to a single
checklist item, exactly as every other field on that table already is.

## Rationale

- The Checklist Engine is stable and has multiple modules (Education,
  Immigration, and now Documents Hub) depending on its current shape.
- There is no confirmed business requirement today for one Student/Case
  to have multiple parallel checklist instances (the `UNIQUE (owner_type,
  owner_id)` constraint doesn't even allow it yet) — the "reuse across
  Canada/France/Quebec" scenario cannot occur in the system as it exists,
  regardless of where document-level metadata is stored.
- Moving these fields to a different table (e.g. `checklist_instance_items`)
  would not solve true cross-owner file reuse either, since that table is
  equally 1:1 with a single owner today. Solving reuse requires a deeper
  change than "move some columns."

## Consequences

- v1 cannot deduplicate a physical file across two different Students/Cases
  — uploading "the same" passport for two separate applications means two
  separate `uploaded_files` rows (and, if truly needed, two separate
  storage objects) today.
- This is an accepted, explicit limitation for v1, not a silently deferred
  bug.

## Roadmap note (v2, not current technical debt)

If the business later needs one Student/Case to run multiple parallel
applications (checklist instances) and reuse the same physical document
across them, the recommended shape is a new `documents.document_instance`
table sitting between the physical file and its usages:

```
document_instance (id, storage_path, mime_type, size_bytes, country,
                    expiry_date, issue_date, tags, ...)
        ↑ referenced by (many-to-many)
checklist_instance_item  →  now points to a document_instance,
                             not directly owning file metadata
```

This is a genuine schema redesign of the Checklist Engine's core
relationships and should be scoped, reviewed, and decided as its own
piece of work when (and only when) a real multi-application-per-Student
requirement exists — not spec'd speculatively now.
