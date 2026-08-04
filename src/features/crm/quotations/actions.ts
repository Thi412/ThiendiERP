"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { CreateQuotationSchema, RejectQuotationSchema, type CreateQuotationInput } from "./schemas";

export interface QuotationActionResult {
  success: boolean;
  error?: string;
  quotationId?: string;
}

/**
 * Create a Quotation — SRS-014 (amended). Takes a plain object rather than
 * FormData: the line-items array is naturally structured client-side (an
 * "add row" form), and Server Actions can be called directly with a JS
 * argument, not only via a <form action> — no need to serialize the items
 * array into a single hidden FormData field.
 */
export async function createQuotation(input: CreateQuotationInput): Promise<QuotationActionResult> {
  const parsed = CreateQuotationSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const supabase = await createClient();

  const { data: quotationId, error } = await supabase.schema("crm").rpc("create_quotation_draft", {
    p_opportunity_id: parsed.data.opportunityId,
    p_items: parsed.data.items.map((item) => ({
      product_name: item.productName,
      description: item.description || null,
      quantity: item.quantity,
      unit_price: item.unitPrice,
      product_type: item.productType,
      course_category: item.productType === "education" ? (item.courseCategory ?? null) : null,
      country: item.productType === "education" && item.courseCategory === "study_abroad" ? (item.country ?? null) : null,
    })),
    p_valid_until: parsed.data.validUntil || null,
    p_discount_percent: parsed.data.discountPercent,
  });

  if (error || !quotationId) {
    // crm.create_quotation_draft() (migration 018) raises deliberately
    // user-appropriate exception text (e.g. "must have at least one line
    // item"), safe to surface as-is — same reasoning as qualifyLead().
    return { success: false, error: error?.message ?? "Could not create Quotation." };
  }

  revalidatePath(`/crm/opportunities/${parsed.data.opportunityId}`);
  return { success: true, quotationId };
}

function freshCorrelationId(): string | null {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : null;
}

export async function submitQuotationForApproval(
  quotationId: string,
  opportunityId: string,
): Promise<QuotationActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.schema("crm").rpc("submit_quotation_for_approval", {
    p_quotation_id: quotationId,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/crm/opportunities/${opportunityId}`);
  return { success: true };
}

export async function approveQuotation(quotationId: string, opportunityId: string): Promise<QuotationActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.schema("crm").rpc("approve_quotation", {
    p_quotation_id: quotationId,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/crm/opportunities/${opportunityId}`);
  return { success: true };
}

export async function sendQuotation(quotationId: string, opportunityId: string): Promise<QuotationActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .schema("crm")
    .rpc("send_quotation", { p_quotation_id: quotationId, p_correlation_id: freshCorrelationId() });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/crm/opportunities/${opportunityId}`);
  return { success: true };
}

export async function acceptQuotation(quotationId: string, opportunityId: string): Promise<QuotationActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .schema("crm")
    .rpc("accept_quotation", { p_quotation_id: quotationId, p_correlation_id: freshCorrelationId() });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/crm/opportunities/${opportunityId}`);
  return { success: true };
}

export async function rejectQuotation(
  quotationId: string,
  opportunityId: string,
  reason: string,
): Promise<QuotationActionResult> {
  const parsed = RejectQuotationSchema.safeParse({ quotationId, reason });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const supabase = await createClient();
  const { error } = await supabase.schema("crm").rpc("reject_quotation", {
    p_quotation_id: quotationId,
    p_reason: reason,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/crm/opportunities/${opportunityId}`);
  return { success: true };
}
