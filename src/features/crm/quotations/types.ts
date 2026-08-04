/**
 * Quotation domain types — Phase 2, second slice (Opportunity → Quotation).
 * SRS-014 (amended). Mirrors crm.quotations / crm.quotation_items
 * (migration 016) in camelCase.
 */

export type QuotationStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "sent"
  | "viewed"
  | "accepted"
  | "rejected"
  | "expired"
  | "cancelled";

export type ProductType = "education" | "immigration" | "other";
export type CourseCategory = "study_abroad" | "language_center";

export interface QuotationItem {
  id: string;
  productName: string;
  description: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  productType: ProductType;
  courseCategory: CourseCategory | null;
  country: string | null;
}

export interface Quotation {
  id: string;
  opportunityId: string;
  version: number;
  status: QuotationStatus;
  rejectedReason: string | null;
  currency: string;
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  totalAmount: number;
  validUntil: string | null;
  createdAt: string;
  items: QuotationItem[];
}

export const QUOTATION_STATUS_LABEL: Record<QuotationStatus, string> = {
  draft: "Draft",
  pending_approval: "Pending Approval",
  approved: "Approved",
  sent: "Sent",
  viewed: "Viewed",
  accepted: "Accepted",
  rejected: "Rejected",
  expired: "Expired",
  cancelled: "Cancelled",
};

export const QUOTATION_STATUS_BADGE_VARIANT: Record<
  QuotationStatus,
  "neutral" | "info" | "primary" | "success" | "danger" | "warning"
> = {
  draft: "neutral",
  pending_approval: "warning",
  approved: "info",
  sent: "info",
  viewed: "primary",
  accepted: "success",
  rejected: "danger",
  expired: "neutral",
  cancelled: "neutral",
};
