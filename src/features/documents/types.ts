/**
 * Document Checklist Engine (SRS-026) domain types. Generic across every
 * module — Immigration is the first real consumer (this round), Education/
 * HR/Finance/Partnership can call the exact same
 * documents.create_checklist_instance() from their own ContractSigned (or
 * other) handlers without any change to this schema or these types.
 */

export type ChecklistItemStatus = "pending" | "uploaded" | "verified" | "rejected";
export type AIVerificationStatus = "pending" | "looks_correct" | "flagged" | "not_applicable";

export interface UploadedFile {
  id: string;
  version: number;
  storagePath: string;
  bucket: string;
  originalFilename: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  aiVerificationStatus: AIVerificationStatus;
  aiVerificationNotes: string | null;
  uploadedAt: string;
}

export interface ChecklistInstanceItem {
  id: string;
  label: string;
  description: string | null;
  documentType: string | null;
  isRequired: boolean;
  status: ChecklistItemStatus;
  rejectedReason: string | null;
  dueDate: string | null;
  /** Every version ever uploaded for this item, newest first — the CURRENT one is files[0]. */
  files: UploadedFile[];
}

export interface ChecklistInstance {
  id: string;
  module: string;
  ownerType: string;
  ownerId: string;
  status: "in_progress" | "completed" | "cancelled";
  items: ChecklistInstanceItem[];
}

export const ITEM_STATUS_LABEL: Record<ChecklistItemStatus, string> = {
  pending: "Pending",
  uploaded: "Uploaded",
  verified: "Verified",
  rejected: "Rejected",
};

export const ITEM_STATUS_BADGE_VARIANT: Record<
  ChecklistItemStatus,
  "neutral" | "info" | "primary" | "success" | "danger" | "warning"
> = {
  pending: "neutral",
  uploaded: "info",
  verified: "success",
  rejected: "danger",
};
