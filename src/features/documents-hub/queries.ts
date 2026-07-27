import { createClient } from "@/lib/supabase/server";
import type { HubEntry, HubFilters, MissingDocumentEntry } from "./types";
import type { ParsedSearch } from "./smart-search-parser";

function toHubEntry(row: {
  id: string;
  version: number;
  bucket: string;
  storage_path: string;
  original_filename: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  ai_verification_status: HubEntry["aiVerificationStatus"];
  country: string | null;
  expiry_date: string | null;
  issue_date: string | null;
  tags: string[];
  ocr_status: HubEntry["ocrStatus"];
  ai_indexed: boolean;
  archived: boolean;
  uploaded_by: string | null;
  uploaded_at: string;
  checklist_instance_item_id: string;
  document_label: string;
  document_type: string | null;
  item_status: HubEntry["itemStatus"];
  is_required: boolean;
  checklist_instance_id: string;
  module: string;
  entity_type: string;
  entity_id: string;
  owner_company_id: string;
  owner_branch_id: string;
  entity_name: string | null;
  entity_code: string | null;
}): HubEntry {
  return {
    id: row.id,
    version: row.version,
    bucket: row.bucket,
    storagePath: row.storage_path,
    originalFilename: row.original_filename,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    aiVerificationStatus: row.ai_verification_status,
    country: row.country,
    expiryDate: row.expiry_date,
    issueDate: row.issue_date,
    tags: row.tags ?? [],
    ocrStatus: row.ocr_status,
    aiIndexed: row.ai_indexed,
    archived: row.archived,
    uploadedBy: row.uploaded_by,
    uploadedAt: row.uploaded_at,
    checklistInstanceItemId: row.checklist_instance_item_id,
    documentLabel: row.document_label,
    documentType: row.document_type,
    itemStatus: row.item_status,
    isRequired: row.is_required,
    checklistInstanceId: row.checklist_instance_id,
    module: row.module,
    entityType: row.entity_type,
    entityId: row.entity_id,
    ownerCompanyId: row.owner_company_id,
    ownerBranchId: row.owner_branch_id,
    entityName: row.entity_name,
    entityCode: row.entity_code,
  };
}

const HUB_COLUMNS =
  "id, version, bucket, storage_path, original_filename, mime_type, size_bytes, ai_verification_status, country, expiry_date, issue_date, tags, ocr_status, ai_indexed, archived, uploaded_by, uploaded_at, checklist_instance_item_id, document_label, document_type, item_status, is_required, checklist_instance_id, module, entity_type, entity_id, owner_company_id, owner_branch_id, entity_name, entity_code";

export interface HubListResult {
  entries: HubEntry[];
  totalCount: number;
}

/**
 * The Hub's main table query — every filter in the sidebar (brief #3)
 * combines here (AND semantics), matching the brief's "cho phép kết hợp
 * nhiều điều kiện". Smart Search (brief #5) is simplified for v1 to a
 * single search across document label/filename/entity name — a full
 * federated search returning separately-categorized Student/Contract/
 * Invoice results is a larger, separate feature, not attempted here.
 */
export async function getHubEntries(filters: HubFilters & Pick<ParsedSearch, "isExpiredKeyword"> = {}): Promise<HubListResult> {
  const supabase = await createClient();
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 30;
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .schema("documents")
    .from("hub_entries")
    .select(HUB_COLUMNS, { count: "exact" });

  // Archived documents are hidden from every default view (brief #3's
  // Bulk Actions "Archive" means "hidden by default, still real data") —
  // only a view/filter that explicitly asks for archived=true sees them.
  query = query.eq("archived", filters.archived ?? false);

  if (filters.search) {
    const term = filters.search.replace(/[%_]/g, "").trim();
    if (term) {
      query = query.or(`document_label.ilike.%${term}%,original_filename.ilike.%${term}%,entity_name.ilike.%${term}%`);
    }
  }

  if (filters.documentType) query = query.eq("document_type", filters.documentType);
  if (filters.documentTypes?.length) query = query.in("document_type", filters.documentTypes);
  if (filters.country) query = query.eq("country", filters.country);
  if (filters.countries?.length) query = query.in("country", filters.countries);
  if (filters.entityType) query = query.eq("entity_type", filters.entityType);
  if (filters.entityTypes?.length) query = query.in("entity_type", filters.entityTypes);
  if (filters.status) query = query.eq("item_status", filters.status);
  if (filters.statuses?.length) query = query.in("item_status", filters.statuses);
  if (filters.tag) query = query.contains("tags", [filters.tag]);

  if (filters.isExpiredKeyword) {
    query = query.not("expiry_date", "is", null).lt("expiry_date", new Date().toISOString().slice(0, 10));
  } else if (filters.expiringWithinDays !== undefined) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() + filters.expiringWithinDays);
    query = query.not("expiry_date", "is", null).lte("expiry_date", cutoff.toISOString().slice(0, 10));
  }

  query = query
    .order(filters.sortBy ?? "uploaded_at", { ascending: filters.sortDir === "asc" })
    .range(from, to);

  const { data, error, count } = await query;

  if (error) {
    throw new Error(`Failed to load Documents: ${error.message}`);
  }

  return { entries: (data ?? []).map(toHubEntry), totalCount: count ?? 0 };
}

export async function getRecentlyUploaded(limit = 8): Promise<HubEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("documents")
    .from("hub_entries")
    .select(HUB_COLUMNS)
    .eq("archived", false)
    .order("uploaded_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Failed to load recent documents: ${error.message}`);
  return (data ?? []).map(toHubEntry);
}

export async function getPendingVerification(limit = 8): Promise<HubEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("documents")
    .from("hub_entries")
    .select(HUB_COLUMNS)
    .eq("item_status", "uploaded")
    .eq("archived", false)
    .order("uploaded_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Failed to load pending verification: ${error.message}`);
  return (data ?? []).map(toHubEntry);
}

export async function getExpiringDocuments(withinDays = 90): Promise<HubEntry[]> {
  const supabase = await createClient();
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() + withinDays);

  const { data, error } = await supabase
    .schema("documents")
    .from("hub_entries")
    .select(HUB_COLUMNS)
    .eq("archived", false)
    .not("expiry_date", "is", null)
    .lte("expiry_date", cutoff.toISOString().slice(0, 10))
    .order("expiry_date", { ascending: true });

  if (error) throw new Error(`Failed to load expiring documents: ${error.message}`);
  return (data ?? []).map(toHubEntry);
}

/**
 * Missing Documents (brief #8) — checklist items with NO successful
 * upload yet (pending/rejected). These are documents.checklist_instance_items
 * rows, not hub_entries rows, since a "missing" document has no file to
 * be a row in the files table — reading the Checklist Engine's own
 * tables directly, exactly as the brief specifies ("Documents Hub phải
 * dùng trực tiếp Document Checklist Engine").
 */
export async function getMissingDocuments(limit = 50): Promise<MissingDocumentEntry[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .schema("documents")
    .from("checklist_instance_items")
    .select(
      "id, label, document_type, status, checklist_instance_id, checklist_instances!inner(id, owner_type, owner_id)",
    )
    .in("status", ["pending", "rejected"])
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Failed to load missing documents: ${error.message}`);

  type Row = {
    id: string;
    label: string;
    document_type: string | null;
    status: "pending" | "rejected";
    checklist_instance_id: string;
    checklist_instances: { id: string; owner_type: string; owner_id: string };
  };
  const rows = (data ?? []) as unknown as Row[];

  const studentIds = rows
    .filter((r) => r.checklist_instances.owner_type === "education_enrollment")
    .map((r) => r.checklist_instances.owner_id);
  const caseIds = rows
    .filter((r) => r.checklist_instances.owner_type === "immigration_case")
    .map((r) => r.checklist_instances.owner_id);

  const [{ data: students }, { data: cases }] = await Promise.all([
    studentIds.length
      ? supabase.schema("education").from("students").select("id, full_name").in("id", studentIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string }[] }),
    caseIds.length
      ? supabase.schema("immigration").from("cases").select("id, applicant_name").in("id", caseIds)
      : Promise.resolve({ data: [] as { id: string; applicant_name: string }[] }),
  ]);

  const nameByStudentId = new Map((students ?? []).map((s) => [s.id, s.full_name]));
  const nameByCaseId = new Map((cases ?? []).map((c) => [c.id, c.applicant_name]));

  return rows.map((r) => ({
    checklistInstanceItemId: r.id,
    label: r.label,
    documentType: r.document_type,
    status: r.status,
    entityType: r.checklist_instances.owner_type,
    entityId: r.checklist_instances.owner_id,
    entityName:
      nameByStudentId.get(r.checklist_instances.owner_id) ?? nameByCaseId.get(r.checklist_instances.owner_id) ?? null,
    checklistInstanceId: r.checklist_instance_id,
  }));
}

export interface HubDashboardSummary {
  totalDocuments: number;
  missingCount: number;
  pendingVerificationCount: number;
  verifiedCount: number;
  verifiedPercent: number;
  expiredCount: number;
  expiringSoonCount: number;
  byCountry: { country: string; count: number }[];
  byType: { type: string; count: number }[];
  totalStorageBytes: number;
}

export async function getHubDashboardSummary(): Promise<HubDashboardSummary> {
  const supabase = await createClient();

  const [{ data: allEntries, error }, missing] = await Promise.all([
    supabase
      .schema("documents")
      .from("hub_entries")
      .select("country, document_type, size_bytes, item_status, expiry_date")
      .eq("archived", false),
    getMissingDocuments(1000),
  ]);

  if (error) throw new Error(`Failed to load dashboard summary: ${error.message}`);

  const rows = allEntries ?? [];
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() + 90);
  const cutoffStr = cutoff.toISOString().slice(0, 10);
  const todayStr = new Date().toISOString().slice(0, 10);

  const byCountryMap = new Map<string, number>();
  const byTypeMap = new Map<string, number>();
  let totalStorageBytes = 0;
  let pendingVerificationCount = 0;
  let verifiedCount = 0;
  let expiringSoonCount = 0;
  let expiredCount = 0;

  for (const row of rows) {
    if (row.country) byCountryMap.set(row.country, (byCountryMap.get(row.country) ?? 0) + 1);
    if (row.document_type) byTypeMap.set(row.document_type, (byTypeMap.get(row.document_type) ?? 0) + 1);
    totalStorageBytes += row.size_bytes ?? 0;
    if (row.item_status === "uploaded") pendingVerificationCount += 1;
    if (row.item_status === "verified") verifiedCount += 1;
    if (row.expiry_date && row.expiry_date < todayStr) expiredCount += 1;
    else if (row.expiry_date && row.expiry_date <= cutoffStr) expiringSoonCount += 1;
  }

  return {
    totalDocuments: rows.length,
    missingCount: missing.length,
    pendingVerificationCount,
    verifiedCount,
    verifiedPercent: rows.length > 0 ? Math.round((verifiedCount / rows.length) * 100) : 0,
    expiredCount,
    expiringSoonCount,
    byCountry: Array.from(byCountryMap.entries()).map(([country, count]) => ({ country, count })),
    byType: Array.from(byTypeMap.entries()).map(([type, count]) => ({ type, count })),
    totalStorageBytes,
  };
}

export async function getVersionsForChecklistItem(checklistInstanceItemId: string): Promise<HubEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("documents")
    .from("hub_entries")
    .select(HUB_COLUMNS)
    .eq("checklist_instance_item_id", checklistInstanceItemId)
    .order("version", { ascending: false });

  if (error) throw new Error(`Failed to load document versions: ${error.message}`);
  return (data ?? []).map(toHubEntry);
}

export interface SavedView {
  id: string;
  name: string;
  filters: HubFilters;
  columns: string[] | null;
  icon: string | null;
  color: string | null;
  isSystem: boolean;
  isDefault: boolean;
  displayOrder: number;
  shared: boolean;
  pinned: boolean;
}

export async function getSavedViews(): Promise<SavedView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("documents")
    .from("saved_views")
    .select("id, name, filters, columns, icon, color, is_system, is_default, display_order, shared, pinned")
    .order("display_order", { ascending: true });

  if (error) throw new Error(`Failed to load Saved Views: ${error.message}`);

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    filters: (row.filters as HubFilters) ?? {},
    columns: row.columns as string[] | null,
    icon: row.icon,
    color: row.color,
    isSystem: row.is_system,
    isDefault: row.is_default,
    displayOrder: row.display_order,
    shared: row.shared,
    pinned: row.pinned,
  }));
}

export interface DocumentTimelineEntry {
  eventName: string;
  createdAt: string;
  actorId: string | null;
  details: Record<string, unknown>;
}

/**
 * A single document's activity feed (brief #11: "activity feed, không
 * dùng table"). Merges events keyed to the file's own id (Uploaded/
 * Replaced/Deleted/Archived/VersionRestored, aggregate_type=
 * 'uploaded_file') with events keyed to its parent checklist item
 * (Verified/Rejected, aggregate_type='checklist_instance_item') — a
 * single document's full history spans both, since verify/reject act on
 * the checklist SLOT, not any one file version specifically.
 */
export async function getDocumentTimeline(
  uploadedFileId: string,
  checklistInstanceItemId: string,
): Promise<DocumentTimelineEntry[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .schema("core")
    .from("domain_events")
    .select("event_name, created_at, actor_id, payload")
    .or(`aggregate_id.eq.${uploadedFileId},aggregate_id.eq.${checklistInstanceItemId}`)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to load document timeline: ${error.message}`);

  return (data ?? []).map((row) => ({
    eventName: row.event_name,
    createdAt: row.created_at,
    actorId: row.actor_id,
    details: (row.payload as Record<string, unknown>) ?? {},
  }));
}
