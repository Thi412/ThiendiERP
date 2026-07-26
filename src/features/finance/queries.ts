import { createClient } from "@/lib/supabase/server";
import type { Invoice, PaymentSchedule, Payment } from "./types";

/** The Invoice for an Opportunity's signed Contract, if Finance has processed the ContractSigned event yet. */
export async function getInvoiceForOpportunity(opportunityId: string): Promise<Invoice | null> {
  const supabase = await createClient();

  const { data: invoice, error } = await supabase
    .schema("finance")
    .from("invoices")
    .select("id, opportunity_id, contract_id, invoice_number, status, currency, total_amount, amount_paid, issued_at")
    .eq("opportunity_id", opportunityId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load Invoice: ${error.message}`);
  }

  if (!invoice) {
    return null;
  }

  const { data: schedules, error: schedulesError } = await supabase
    .schema("finance")
    .from("payment_schedules")
    .select("id, installment_number, due_date, amount, status")
    .eq("invoice_id", invoice.id)
    .order("installment_number");

  if (schedulesError) {
    throw new Error(`Failed to load Payment Schedules: ${schedulesError.message}`);
  }

  const mappedSchedules: PaymentSchedule[] = (schedules ?? []).map((row) => ({
    id: row.id,
    installmentNumber: row.installment_number,
    dueDate: row.due_date,
    amount: row.amount,
    status: row.status,
  }));

  return {
    id: invoice.id,
    opportunityId: invoice.opportunity_id,
    contractId: invoice.contract_id,
    invoiceNumber: invoice.invoice_number,
    status: invoice.status,
    currency: invoice.currency,
    totalAmount: invoice.total_amount,
    amountPaid: invoice.amount_paid,
    issuedAt: invoice.issued_at,
    schedules: mappedSchedules,
  };
}

export interface InvoiceListFilters {
  search?: string;
  status?: Invoice["status"];
  sortBy?: "created_at" | "invoice_number" | "status" | "total_amount";
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface InvoiceListResult {
  invoices: Invoice[];
  totalCount: number;
}

function toInvoiceSummary(row: {
  id: string;
  opportunity_id: string;
  contract_id: string;
  invoice_number: string;
  status: Invoice["status"];
  currency: string;
  total_amount: number;
  amount_paid: number;
  issued_at: string;
}): Invoice {
  return {
    id: row.id,
    opportunityId: row.opportunity_id,
    contractId: row.contract_id,
    invoiceNumber: row.invoice_number,
    status: row.status,
    currency: row.currency,
    totalAmount: row.total_amount,
    amountPaid: row.amount_paid,
    issuedAt: row.issued_at,
    schedules: [],
  };
}

/** Invoice List — CRM Core phase, Milestone 10. Mirrors getStudentsList()/getCasesList() exactly. */
export async function getInvoicesList(filters: InvoiceListFilters = {}): Promise<InvoiceListResult> {
  const supabase = await createClient();
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 20;
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .schema("finance")
    .from("invoices")
    .select("id, opportunity_id, contract_id, invoice_number, status, currency, total_amount, amount_paid, issued_at", {
      count: "exact",
    });

  if (filters.search) {
    const term = filters.search.replace(/[%_]/g, "").trim();
    if (term) {
      query = query.ilike("invoice_number", `%${term}%`);
    }
  }

  if (filters.status) {
    query = query.eq("status", filters.status);
  }

  query = query.order(filters.sortBy ?? "created_at", { ascending: filters.sortDir === "asc" }).range(from, to);

  const { data, error, count } = await query;

  if (error) {
    throw new Error(`Failed to load Invoices: ${error.message}`);
  }

  return { invoices: (data ?? []).map(toInvoiceSummary), totalCount: count ?? 0 };
}

/** A single Invoice by id, with Payment Schedules — for the Invoice Detail page. */
export async function getInvoice(invoiceId: string): Promise<Invoice | null> {
  const supabase = await createClient();

  const { data: invoice, error } = await supabase
    .schema("finance")
    .from("invoices")
    .select("id, opportunity_id, contract_id, invoice_number, status, currency, total_amount, amount_paid, issued_at")
    .eq("id", invoiceId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load Invoice: ${error.message}`);
  }

  if (!invoice) {
    return null;
  }

  const { data: schedules, error: schedulesError } = await supabase
    .schema("finance")
    .from("payment_schedules")
    .select("id, installment_number, due_date, amount, status")
    .eq("invoice_id", invoice.id)
    .order("installment_number");

  if (schedulesError) {
    throw new Error(`Failed to load Payment Schedules: ${schedulesError.message}`);
  }

  return {
    ...toInvoiceSummary(invoice),
    schedules: (schedules ?? []).map((row) => ({
      id: row.id,
      installmentNumber: row.installment_number,
      dueDate: row.due_date,
      amount: row.amount,
      status: row.status,
    })),
  };
}

/** Every recorded Payment for one Invoice. */
export async function getPaymentsForInvoice(invoiceId: string): Promise<Payment[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .schema("finance")
    .from("payments")
    .select("id, invoice_id, payment_schedule_id, amount, method, reference, paid_at")
    .eq("invoice_id", invoiceId)
    .order("paid_at", { ascending: false });

  if (error) {
    throw new Error(`Failed to load Payments: ${error.message}`);
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    invoiceId: row.invoice_id,
    paymentScheduleId: row.payment_schedule_id,
    amount: row.amount,
    method: row.method,
    reference: row.reference,
    paidAt: row.paid_at,
  }));
}

export interface RevenueSummary {
  totalInvoiced: number;
  totalCollected: number;
  totalOutstanding: number;
  overdueCount: number;
  overdueAmount: number;
}

/**
 * Revenue dashboard summary — CRM Core phase, Milestone 10. "Overdue" is
 * computed here at read time (a pending payment_schedules installment
 * whose due_date has passed) rather than as a stored, manually-triggered
 * invoice status — see migration 072's own header comment for why.
 */
export async function getRevenueSummary(): Promise<RevenueSummary> {
  const supabase = await createClient();

  const { data: invoices, error } = await supabase
    .schema("finance")
    .from("invoices")
    .select("total_amount, amount_paid, status")
    .neq("status", "cancelled");

  if (error) {
    throw new Error(`Failed to load revenue summary: ${error.message}`);
  }

  const totalInvoiced = (invoices ?? []).reduce((sum, inv) => sum + inv.total_amount, 0);
  const totalCollected = (invoices ?? []).reduce((sum, inv) => sum + inv.amount_paid, 0);

  const { data: overdueSchedules, error: overdueError } = await supabase
    .schema("finance")
    .from("payment_schedules")
    .select("amount")
    .eq("status", "pending")
    .lt("due_date", new Date().toISOString().slice(0, 10));

  if (overdueError) {
    throw new Error(`Failed to load overdue schedules: ${overdueError.message}`);
  }

  const overdueAmount = (overdueSchedules ?? []).reduce((sum, s) => sum + s.amount, 0);

  return {
    totalInvoiced,
    totalCollected,
    totalOutstanding: totalInvoiced - totalCollected,
    overdueCount: (overdueSchedules ?? []).length,
    overdueAmount,
  };
}
