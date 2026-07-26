/**
 * Finance domain types. Invoices are created only inside
 * finance.handle_contract_signed() (migration 026), called exclusively
 * by the Event Bus dispatcher. finance.record_payment()/
 * finance.cancel_invoice() (Milestone 10, Finance Foundation) are this
 * module's first real mutations — a Payment IS a legitimate human action,
 * unlike Invoice creation itself.
 */

export type InvoiceStatus = "issued" | "partially_paid" | "paid" | "overdue" | "cancelled";

export interface PaymentSchedule {
  id: string;
  installmentNumber: number;
  dueDate: string;
  amount: number;
  status: "pending" | "paid" | "overdue";
}

export interface Payment {
  id: string;
  invoiceId: string;
  paymentScheduleId: string | null;
  amount: number;
  method: "cash" | "bank_transfer" | "card" | "e_wallet" | "other";
  reference: string | null;
  paidAt: string;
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
