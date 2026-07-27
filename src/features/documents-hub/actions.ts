"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireCurrentUserContext } from "@/lib/auth/current-user-context";
import type { HubFilters } from "./types";
import {
  getHubEntries,
  getDocumentTimeline as getDocumentTimelineQuery,
  getVersionsForChecklistItem as getVersionsForChecklistItemQuery,
  type HubListResult,
  type DocumentTimelineEntry,
} from "./queries";
import type { ParsedSearch } from "./smart-search-parser";
import type { HubEntry } from "./types";

/**
 * Called directly from the Browse client component (not via a page-level
 * searchParams re-render) so that searching/filtering/sorting/paginating
 * only ever re-renders the table subtree — the brief's own "no full page
 * reload" requirement. A Server Action is still just an RPC call from the
 * client's point of view; nothing here requires a separate REST route.
 */
export async function searchHubEntriesAction(
  filters: HubFilters & Pick<ParsedSearch, "isExpiredKeyword">,
): Promise<HubListResult> {
  return getHubEntries(filters);
}

/** Thin Server Action wrappers — queries.ts itself is server-only (it imports the server Supabase client), so a Client Component (Detail Panel) must go through actions.ts, never import queries.ts directly. */
export async function getDocumentTimelineAction(
  uploadedFileId: string,
  checklistInstanceItemId: string,
): Promise<DocumentTimelineEntry[]> {
  return getDocumentTimelineQuery(uploadedFileId, checklistInstanceItemId);
}

export async function getVersionsForChecklistItemAction(checklistInstanceItemId: string): Promise<HubEntry[]> {
  return getVersionsForChecklistItemQuery(checklistInstanceItemId);
}

export interface HubActionResult {
  success: boolean;
  error?: string;
  id?: string;
}

export async function createSavedView(
  name: string,
  filters: HubFilters,
  options?: { icon?: string; color?: string; shared?: boolean },
): Promise<HubActionResult> {
  const context = await requireCurrentUserContext();
  const supabase = await createClient();

  const { data, error } = await supabase
    .schema("documents")
    .from("saved_views")
    .insert({
      company_id: context.companyId,
      user_id: context.userId,
      name,
      filters: JSON.parse(JSON.stringify(filters)),
      icon: options?.icon ?? null,
      color: options?.color ?? null,
      shared: options?.shared ?? false,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { success: false, error: error?.message ?? "Could not create this Saved View." };
  }

  revalidatePath("/documents");
  return { success: true, id: data.id };
}

export async function toggleSavedViewPinned(viewId: string, pinned: boolean): Promise<HubActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.schema("documents").from("saved_views").update({ pinned }).eq("id", viewId);

  if (error) return { success: false, error: error.message };
  revalidatePath("/documents");
  return { success: true };
}

export async function reorderSavedView(viewId: string, displayOrder: number): Promise<HubActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .schema("documents")
    .from("saved_views")
    .update({ display_order: displayOrder })
    .eq("id", viewId);

  if (error) return { success: false, error: error.message };
  revalidatePath("/documents");
  return { success: true };
}

export async function deleteSavedView(viewId: string): Promise<HubActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.schema("documents").from("saved_views").delete().eq("id", viewId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/documents");
  return { success: true };
}

/**
 * Edit a document's own metadata (country/expiry/issue date/tags) — a
 * plain table UPDATE, already covered by the Checklist Engine's own
 * existing `uploaded_files_update` RLS policy (migration 042). Not a new
 * mutation function, since this is a metadata edit, not a business state
 * transition (matching updateLeadMeta()/updateOpportunityMeta()'s own
 * established reasoning).
 */
export async function updateDocumentMetadata(
  fileId: string,
  fields: { country?: string | null; expiryDate?: string | null; issueDate?: string | null; tags?: string[] },
): Promise<HubActionResult> {
  const supabase = await createClient();

  const { error } = await supabase
    .schema("documents")
    .from("uploaded_files")
    .update({
      ...(fields.country !== undefined ? { country: fields.country } : {}),
      ...(fields.expiryDate !== undefined ? { expiry_date: fields.expiryDate } : {}),
      ...(fields.issueDate !== undefined ? { issue_date: fields.issueDate } : {}),
      ...(fields.tags !== undefined ? { tags: fields.tags } : {}),
    })
    .eq("id", fileId);

  if (error) {
    return { success: false, error: "Could not update this document. You may not have permission." };
  }

  revalidatePath("/documents");
  return { success: true };
}

/**
 * Bulk Actions (confirmed MVP scope: Download/Delete/Verify/Archive/
 * Export — NOT Move/OCR/AI/Convert this round). Each iterates the
 * existing, single-item, permission-checked functions rather than
 * inventing a bulk-specific RPC — every item still gets its own explicit
 * permission check and its own event, exactly as if done one at a time.
 * Partial failure is reported per-item, not all-or-nothing, since one
 * file lacking permission or already in a terminal state shouldn't block
 * the rest of a 50-item selection.
 */
export async function restoreVersionAction(
  checklistInstanceItemId: string,
  sourceVersion: number,
): Promise<HubActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.schema("documents").rpc("restore_uploaded_file_version", {
    p_checklist_instance_item_id: checklistInstanceItemId,
    p_source_version: sourceVersion,
    p_correlation_id: null,
  });

  if (error || !data) {
    return { success: false, error: error?.message ?? "Could not restore this version." };
  }

  revalidatePath("/documents");
  return { success: true, id: data };
}

export interface BulkActionResult {
  successCount: number;
  failures: { id: string; error: string }[];
}

export async function bulkVerify(checklistInstanceItemIds: string[]): Promise<BulkActionResult> {
  const supabase = await createClient();
  const failures: { id: string; error: string }[] = [];
  let successCount = 0;

  for (const id of checklistInstanceItemIds) {
    const { error } = await supabase.schema("documents").rpc("verify_checklist_item", {
      p_checklist_instance_item_id: id,
      p_correlation_id: null,
    });
    if (error) failures.push({ id, error: error.message });
    else successCount += 1;
  }

  revalidatePath("/documents");
  return { successCount, failures };
}

export async function bulkArchive(fileIds: string[], archived: boolean): Promise<BulkActionResult> {
  const supabase = await createClient();
  const failures: { id: string; error: string }[] = [];
  let successCount = 0;

  for (const id of fileIds) {
    const { error } = await supabase.schema("documents").rpc("set_uploaded_file_archived", {
      p_uploaded_file_id: id,
      p_archived: archived,
      p_correlation_id: null,
    });
    if (error) failures.push({ id, error: error.message });
    else successCount += 1;
  }

  revalidatePath("/documents");
  return { successCount, failures };
}

export async function bulkDelete(fileIds: string[]): Promise<BulkActionResult> {
  const supabase = await createClient();
  const failures: { id: string; error: string }[] = [];
  let successCount = 0;

  for (const id of fileIds) {
    const { error } = await supabase.schema("documents").rpc("delete_uploaded_file", {
      p_uploaded_file_id: id,
      p_correlation_id: null,
    });
    if (error) failures.push({ id, error: error.message });
    else successCount += 1;
  }

  revalidatePath("/documents");
  return { successCount, failures };
}

/**
 * Bulk Download — returns signed URLs for the caller to trigger
 * sequential browser downloads. A true server-side ZIP bundle is a
 * reasonable v2 enhancement; generating N signed URLs is the honest,
 * simple v1 shape (Storage's own RLS/signed-URL mechanism still governs
 * what each URL can actually reach).
 */
export async function getBulkDownloadUrls(
  files: { id: string; bucket: string; storagePath: string; filename: string }[],
): Promise<{ id: string; filename: string; url: string | null }[]> {
  const supabase = await createClient();

  return Promise.all(
    files.map(async (f) => {
      const { data, error } = await supabase.storage.from(f.bucket).createSignedUrl(f.storagePath, 60);
      return { id: f.id, filename: f.filename, url: error ? null : (data?.signedUrl ?? null) };
    }),
  );
}

/** Bulk Export CSV builder moved to ./csv-export.ts — a "use server" file's every export must be an async Server Action, and this is a pure, synchronous, client-safe function. */
