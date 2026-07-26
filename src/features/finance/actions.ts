"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export interface FinanceActionResult {
  success: boolean;
  error?: string;
}

function freshCorrelationId(): string | null {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : null;
}

/**
 * Record a Payment against an Invoice — CRM Core phase, Milestone 10.
 * Delegates entirely to finance.record_payment() (migration 072), which
 * checks finance.payment.record itself, locks the invoice row, validates
 * against overpayment, and publishes PaymentRecorded.
 */
export async function recordPayment(
  invoiceId: string,
  amount: number,
  method: "cash" | "bank_transfer" | "card" | "e_wallet" | "other",
  reference?: string,
  paymentScheduleId?: string,
): Promise<FinanceActionResult> {
  const supabase = await createClient();

  const { error } = await supabase.schema("finance").rpc("record_payment", {
    p_invoice_id: invoiceId,
    p_amount: amount,
    p_method: method,
    p_reference: reference || null,
    p_payment_schedule_id: paymentScheduleId || null,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/finance");
  revalidatePath(`/finance/${invoiceId}`);
  return { success: true };
}

export async function cancelInvoice(invoiceId: string, reason: string): Promise<FinanceActionResult> {
  const supabase = await createClient();

  const { error } = await supabase.schema("finance").rpc("cancel_invoice", {
    p_invoice_id: invoiceId,
    p_reason: reason,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/finance");
  revalidatePath(`/finance/${invoiceId}`);
  return { success: true };
}
