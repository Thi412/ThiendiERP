import { createClient } from "@/lib/supabase/server";
import type { ChecklistInstance, ChecklistInstanceItem, UploadedFile } from "./types";

/**
 * The single checklist instance for any owner (Immigration Case, Education
 * Enrollment, etc.) — generic across every module via owner_type/owner_id,
 * exactly like Document Management (SRS-025) itself.
 */
export async function getChecklistForOwner(ownerType: string, ownerId: string): Promise<ChecklistInstance | null> {
  const supabase = await createClient();

  const { data: instance, error } = await supabase
    .schema("documents")
    .from("checklist_instances")
    .select("id, module, owner_type, owner_id, status")
    .eq("owner_type", ownerType)
    .eq("owner_id", ownerId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load checklist: ${error.message}`);
  }

  if (!instance) {
    return null;
  }

  const { data: items, error: itemsError } = await supabase
    .schema("documents")
    .from("checklist_instance_items")
    .select("id, label, description, document_type, is_required, status, rejected_reason, due_date")
    .eq("checklist_instance_id", instance.id)
    .order("sort_order");

  if (itemsError) {
    throw new Error(`Failed to load checklist items: ${itemsError.message}`);
  }

  const itemIds = (items ?? []).map((item) => item.id);

  const { data: files, error: filesError } =
    itemIds.length > 0
      ? await supabase
          .schema("documents")
          .from("uploaded_files")
          .select(
            "id, checklist_instance_item_id, version, bucket, storage_path, original_filename, mime_type, size_bytes, ai_verification_status, ai_verification_notes, uploaded_at",
          )
          .in("checklist_instance_item_id", itemIds)
          .is("deleted_at", null)
          .order("version", { ascending: false })
      : { data: [], error: null };

  if (filesError) {
    throw new Error(`Failed to load uploaded files: ${filesError.message}`);
  }

  const filesByItem = new Map<string, UploadedFile[]>();
  for (const row of files ?? []) {
    const list = filesByItem.get(row.checklist_instance_item_id) ?? [];
    list.push({
      id: row.id,
      version: row.version,
      bucket: row.bucket,
      storagePath: row.storage_path,
      originalFilename: row.original_filename,
      mimeType: row.mime_type,
      sizeBytes: row.size_bytes,
      aiVerificationStatus: row.ai_verification_status,
      aiVerificationNotes: row.ai_verification_notes,
      uploadedAt: row.uploaded_at,
    });
    filesByItem.set(row.checklist_instance_item_id, list);
  }

  const mappedItems: ChecklistInstanceItem[] = (items ?? []).map((item) => ({
    id: item.id,
    label: item.label,
    description: item.description,
    documentType: item.document_type,
    isRequired: item.is_required,
    status: item.status,
    rejectedReason: item.rejected_reason,
    dueDate: item.due_date,
    files: filesByItem.get(item.id) ?? [],
  }));

  return {
    id: instance.id,
    module: instance.module,
    ownerType: instance.owner_type,
    ownerId: instance.owner_id,
    status: instance.status,
    items: mappedItems,
  };
}
