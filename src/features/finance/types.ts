/**
 * Finance domain types — the first module built entirely as a
 * ContractSigned event subscriber (SRS-016 §2a, amended). There are no
 * Server Actions in this module for creating Invoices — that only ever
 * happens inside finance.handle_contract_signed() (migration 026), called
 * exclusively by the Event Bus dispatcher under the service_role key. This
 * module's application code is read-only (queries.ts) plus recording a
 * Payment, which IS a legitimate human action.
 */

export type InvoiceStatus = "issued" | "partially_paid" | "paid" | "overdue" | "cancelled";

export interface PaymentSchedule {
  id: string;
  installmentNumber: number;
  dueDate: string;
  amount: number;
  status: "pending" | "paid" | "overdue";
}

export interface Invoice {
  id: string;
  opportunityId: string;
  contractId: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  currency: string;
  totalAmount: number;
  amountPaid: number;
  issuedAt: string;
  schedules: PaymentSchedule[];
}

export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  issued: "Issued",
  partially_paid: "Partially Paid",
  paid: "Paid",
  overdue: "Overdue",
  cancelled: "Cancelled",
};

export const INVOICE_STATUS_BADGE_VARIANT: Record<
  InvoiceStatus,
  "neutral" | "info" | "primary" | "success" | "danger" | "warning"
> = {
  issued: "info",
  partially_paid: "warning",
  paid: "success",
  overdue: "danger",
  cancelled: "neutral",
};
