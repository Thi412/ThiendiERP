/**
 * Immigration domain types — the third module built entirely as a
 * ContractSigned event subscriber (SRS-020 §3.1). Same read-only shape as
 * features/finance/types.ts and features/education/types.ts: no Server
 * Actions create a Case here — that only happens inside
 * immigration.handle_contract_signed() (migration 035), called
 * exclusively by the Event Bus dispatcher.
 */

export type CaseStatus =
  | "case_opened"
  | "document_collection"
  | "application_submitted"
  | "medical"
  | "biometric"
  | "embassy_review"
  | "visa_approved"
  | "visa_rejected"
  | "departure_arranged"
  | "completed"
  | "on_hold"
  | "cancelled"
  | "withdrawn";

export interface ImmigrationCase {
  id: string;
  opportunityId: string;
  contractId: string;
  caseNumber: string;
  applicantName: string;
  applicantEmail: string | null;
  applicantPhone: string | null;
  status: CaseStatus;
  createdAt: string;
}

export const CASE_STATUS_LABEL: Record<CaseStatus, string> = {
  case_opened: "Case Opened",
  document_collection: "Document Collection",
  application_submitted: "Application Submitted",
  medical: "Medical",
  biometric: "Biometric",
  embassy_review: "Embassy Review",
  visa_approved: "Visa Approved",
  visa_rejected: "Visa Rejected",
  departure_arranged: "Departure Arranged",
  completed: "Completed",
  on_hold: "On Hold",
  cancelled: "Cancelled",
  withdrawn: "Withdrawn",
};

export const CASE_STATUS_BADGE_VARIANT: Record<
  CaseStatus,
  "neutral" | "info" | "primary" | "success" | "danger" | "warning"
> = {
  case_opened: "info",
  document_collection: "info",
  application_submitted: "primary",
  medical: "warning",
  biometric: "warning",
  embassy_review: "warning",
  visa_approved: "success",
  visa_rejected: "danger",
  departure_arranged: "success",
  completed: "success",
  on_hold: "neutral",
  cancelled: "danger",
  withdrawn: "danger",
};
