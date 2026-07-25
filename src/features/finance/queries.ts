import { createClient } from "@/lib/supabase/server";
import type { Invoice, PaymentSchedule } from "./types";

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
