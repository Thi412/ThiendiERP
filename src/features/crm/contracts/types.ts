/**
 * Contract domain types — Phase 2, third slice (Quotation → Contract).
 * SRS-015 (amended). Mirrors crm.contracts / crm.contract_items
 * (migration 020) in camelCase.
 */

export type ContractStatus =
  | "draft"
  | "internal_review"
  | "pending_approval"
  | "approved"
  | "sent"
  | "viewed"
  | "signed"
  | "active"
  | "completed"
  | "expired"
  | "cancelled"
  | "terminated";

export interface ContractItem {
  id: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  productType: "education" | "immigration" | "other";
}

export interface Contract {
  id: string;
  opportunityId: string;
  contractNumber: string | null;
  status: ContractStatus;
  currency: string;
  totalValue: number;
  signedAt: string | null;
  signedByName: string | null;
  createdAt: string;
  items: ContractItem[];
}

export const CONTRACT_STATUS_LABEL: Record<ContractStatus, string> = {
  draft: "Draft",
  internal_review: "Internal Review",
  pending_approval: "Pending Approval",
  approved: "Approved",
  sent: "Sent",
  viewed: "Viewed",
  signed: "Signed",
  active: "Active",
  completed: "Completed",
  expired: "Expired",
  cancelled: "Cancelled",
  terminated: "Terminated",
};

export const CONTRACT_STATUS_BADGE_VARIANT: Record<
  ContractStatus,
  "neutral" | "info" | "primary" | "success" | "danger" | "warning"
> = {
  draft: "neutral",
  internal_review: "warning",
  pending_approval: "warning",
  approved: "info",
  sent: "info",
  viewed: "primary",
  signed: "success",
  active: "success",
  completed: "success",
  expired: "neutral",
  cancelled: "danger",
  terminated: "danger",
};
