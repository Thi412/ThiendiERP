import { createClient } from "@/lib/supabase/server";
import type { Quotation, QuotationItem } from "./types";

function toQuotationItem(row: {
  id: string;
  product_name: string;
  description: string | null;
  quantity: number;
  unit_price: number;
  line_total: number;
  product_type: QuotationItem["productType"];
  course_category: QuotationItem["courseCategory"];
  country: string | null;
}): QuotationItem {
  return {
    id: row.id,
    productName: row.product_name,
    description: row.description,
    quantity: row.quantity,
    unitPrice: row.unit_price,
    lineTotal: row.line_total,
    productType: row.product_type,
    courseCategory: row.course_category,
    country: row.country,
  };
}

/** Every version of every Quotation for one Opportunity, newest first, each with its own line items. */
export async function getQuotationsForOpportunity(opportunityId: string): Promise<Quotation[]> {
  const supabase = await createClient();

  const { data: quotations, error } = await supabase
    .schema("crm")
    .from("quotations")
    .select(
      "id, opportunity_id, version, status, rejected_reason, currency, subtotal, discount_percent, discount_amount, total_amount, valid_until, created_at",
    )
    .eq("opportunity_id", opportunityId)
    .order("version", { ascending: false });

  if (error) {
    throw new Error(`Failed to load Quotations: ${error.message}`);
  }

  if (!quotations || quotations.length === 0) {
    return [];
  }

  const { data: items, error: itemsError } = await supabase
    .schema("crm")
    .from("quotation_items")
    .select("id, quotation_id, product_name, description, quantity, unit_price, line_total, product_type, course_category, country")
    .in(
      "quotation_id",
      quotations.map((q) => q.id),
    )
    .order("sort_order");

  if (itemsError) {
    throw new Error(`Failed to load Quotation line items: ${itemsError.message}`);
  }

  const itemsByQuotation = new Map<string, QuotationItem[]>();
  for (const row of items ?? []) {
    const list = itemsByQuotation.get(row.quotation_id) ?? [];
    list.push(toQuotationItem(row));
    itemsByQuotation.set(row.quotation_id, list);
  }

  return quotations.map((q) => ({
    id: q.id,
    opportunityId: q.opportunity_id,
    version: q.version,
    status: q.status,
    rejectedReason: q.rejected_reason,
    currency: q.currency,
    subtotal: q.subtotal,
    discountPercent: q.discount_percent,
    discountAmount: q.discount_amount,
    totalAmount: q.total_amount,
    validUntil: q.valid_until,
    createdAt: q.created_at,
    items: itemsByQuotation.get(q.id) ?? [],
  }));
}
