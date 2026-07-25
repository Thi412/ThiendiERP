-- ============================================================================
-- Migration 049: seed the AI prompt for documents.verify_checklist_item
-- (SRS-026's AI document verification requirement, via the AI Gateway,
-- SRS-019 §9). Without an Active prompt row, the AI Gateway's router.ts
-- throws "No active prompt found" for this feature — every AI-callable
-- feature in this codebase needs one, the same requirement
-- core.test_echo already had (Phase 1's seed.sql).
--
-- This prompt deliberately judges plausibility from METADATA (filename,
-- expected document type) rather than actual file content/OCR — a real
-- vision/OCR pipeline is future work (SRS-025 §7's own "future work" note
-- for OCR applies here too). It still exercises the real mechanism: a real
-- AI Gateway job, a real provider call, real cost/token logging — just a
-- text-only judgment for now.
-- ============================================================================

insert into ai.ai_prompts (name, version, status, content)
values (
  'documents.verify_checklist_item',
  1,
  'active',
  'You are assisting a staff member reviewing an uploaded document for a checklist. '
  || 'The checklist requires a document of type: "{{expected_document_type}}". '
  || 'The uploaded file is named: "{{filename}}". '
  || 'Based ONLY on the filename (you cannot see the file contents), does this look like a plausible match for the expected document type? '
  || 'Respond in exactly this format, two lines: '
  || 'STATUS: looks_correct OR flagged '
  || 'NOTES: a one-sentence explanation.'
);
