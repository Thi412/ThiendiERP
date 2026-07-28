/**
 * Documents Hub v1. Reads `documents.hub_entries` (migration 085), a
 * security_invoker VIEW over the existing, frozen Document Checklist
 * Engine — no new document storage, no restructured relationships. Every
 * field here already exists in the Checklist Engine except country/
 * expiry_date/issue_date/tags/ocr_status/ai_indexed, which are new,
 * additive columns on documents.uploaded_files (migration 085's own
 * header explains why each one was genuinely missing before).
 */

export interface HubEntry {
  id: string;
  version: number;
  bucket: string;
  storagePath: string;
  originalFilename: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  aiVerificationStatus: "pending" | "looks_correct" | "flagged" | "not_applicable";
  country: string | null;
  expiryDate: string | null;
  issueDate: string | null;
  tags: string[];
  ocrStatus: "not_started" | "processing" | "completed" | "failed";
  aiIndexed: boolean;
  archived: boolean;
  uploadedBy: string | null;
  uploadedAt: string;

  checklistInstanceItemId: string;
  documentLabel: string;
  documentType: string | null;
  itemStatus: "pending" | "uploaded" | "verified" | "rejected";
  isRequired: boolean;

  checklistInstanceId: string;
  module: string;
  entityType: string;
  entityId: string;
  ownerCompanyId: string;
  ownerBranchId: string;

  entityName: string | null;
  entityCode: string | null;
}

export interface MissingDocumentEntry {
  checklistInstanceItemId: string;
  label: string;
  documentType: string | null;
  status: "pending" | "rejected";
  entityType: string;
  entityId: string;
  entityName: string | null;
  checklistInstanceId: string;
}

export interface HubFilters {
  search?: string;
  documentType?: string;
  documentTypes?: string[];
  country?: string;
  countries?: string[];
  entityType?: string;
  entityTypes?: string[];
  status?: HubEntry["itemStatus"];
  statuses?: HubEntry["itemStatus"][];
  expiringWithinDays?: number;
  tag?: string;
  archived?: boolean;
  page?: number;
  pageSize?: number;
  sortBy?: "uploaded_at" | "document_label" | "expiry_date" | "item_status";
  sortDir?: "asc" | "desc";
}

export const DOCUMENT_TYPE_OPTIONS = [
  "Passport",
  "Visa",
  "Transcript",
  "Diploma",
  "Language Certificate",
  "Contract",
  "Invoice",
  "Payment",
  "Offer Letter",
  "COE",
  "Medical",
  "Insurance",
  "Bank Statement",
  "Other",
] as const;

export const STATUS_LABEL: Record<HubEntry["itemStatus"], string> = {
  pending: "Missing",
  uploaded: "Pending Verification",
  verified: "Verified",
  rejected: "Rejected",
};

export const STATUS_BADGE_VARIANT: Record<
  HubEntry["itemStatus"],
  "neutral" | "info" | "primary" | "success" | "danger" | "warning"
> = {
  pending: "neutral",
  uploaded: "warning",
  verified: "success",
  rejected: "danger",
};
