"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { submitAIJob } from "@/features/ai-gateway/service";

export interface ChecklistActionResult {
  success: boolean;
  error?: string;
}

/**
 * The browser uploads the file bytes directly to Supabase Storage (see
 * components/documents/upload-checklist-item.tsx) — this action only
 * records the resulting metadata against the checklist item, via
 * documents.upload_checklist_document() (migration 044), which computes
 * the next version number and flips the item's status to 'uploaded'.
 */
export async function recordChecklistUpload(
  checklistInstanceItemId: string,
  storagePath: string,
  originalFilename: string,
  mimeType: string,
  sizeBytes: number,
  revalidatePathTarget: string,
): Promise<ChecklistActionResult> {
  const supabase = await createClient();

  const { error } = await supabase.schema("documents").rpc("upload_checklist_document", {
    p_checklist_instance_item_id: checklistInstanceItemId,
    p_storage_path: storagePath,
    p_original_filename: originalFilename,
    p_mime_type: mimeType,
    p_size_bytes: sizeBytes,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(revalidatePathTarget);
  return { success: true };
}

export async function verifyChecklistItem(
  checklistInstanceItemId: string,
  revalidatePathTarget: string,
): Promise<ChecklistActionResult> {
  const supabase = await createClient();

  const { error } = await supabase
    .schema("documents")
    .rpc("verify_checklist_item", { p_checklist_instance_item_id: checklistInstanceItemId });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(revalidatePathTarget);
  return { success: true };
}

export async function rejectChecklistItem(
  checklistInstanceItemId: string,
  reason: string,
  revalidatePathTarget: string,
): Promise<ChecklistActionResult> {
  const supabase = await createClient();

  const { error } = await supabase
    .schema("documents")
    .rpc("reject_checklist_item", { p_checklist_instance_item_id: checklistInstanceItemId, p_reason: reason });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(revalidatePathTarget);
  return { success: true };
}

/**
 * AI document verification (SRS-026) — a real AI Gateway job (SRS-019),
 * not a mock. Given this round's constraints (no actual OCR/vision
 * pipeline), the job judges plausibility from metadata (filename vs. the
 * checklist item's expected document_type), using the exact same
 * submitAIJob() mechanism every other AI feature in this codebase goes
 * through — never a direct provider call. A human still has the final say
 * (documents.verify_checklist_item() above remains a separate, required
 * action) — this only writes ai_verification_status/notes, per SRS-001 §8.
 */
export async function requestAIVerification(
  uploadedFileId: string,
  originalFilename: string,
  expectedDocumentType: string,
  revalidatePathTarget: string,
): Promise<ChecklistActionResult> {
  const supabase = await createClient();

  try {
    const job = await submitAIJob({
      featureName: "documents.verify_checklist_item",
      input: { filename: originalFilename, expected_document_type: expectedDocumentType },
    });

    if (job.status !== "completed" || !job.output) {
      return { success: false, error: job.errorMessage ?? "AI verification did not complete." };
    }

    const rawText = (job.output as { text?: string }).text ?? "";
    const statusMatch = /STATUS:\s*(looks_correct|flagged)/i.exec(rawText);
    const notesMatch = /NOTES:\s*(.+)/i.exec(rawText);
    const status = statusMatch?.[1]?.toLowerCase() === "flagged" ? "flagged" : "looks_correct";
    const notes = notesMatch?.[1]?.trim() ?? rawText.trim();

    const { error } = await supabase.schema("documents").rpc("record_ai_verification", {
      p_uploaded_file_id: uploadedFileId,
      p_status: status,
      p_notes: notes,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath(revalidatePathTarget);
    return { success: true };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : "AI verification failed." };
  }
}
