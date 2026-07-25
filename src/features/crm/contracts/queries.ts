import { createClient } from "@/lib/supabase/server";
import type { Contract, ContractItem } from "./types";

/** The single Contract for an Opportunity, if one has been prepared (upserted from an accepted Quotation), with its line items. */
export async function getContractForOpportunity(opportunityId: string): Promise<Contract | null> {
  const supabase = await createClient();

  const { data: contract, error } = await supabase
    .schema("crm")
    .from("contracts")
    .select(
      "id, opportunity_id, contract_number, status, currency, total_value, signed_at, signed_by_name, created_at",
    )
    .eq("opportunity_id", opportunityId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load Contract: ${error.message}`);
  }

  if (!contract) {
    return null;
  }

  const { data: items, error: itemsError } = await supabase
    .schema("crm")
    .from("contract_items")
    .select("id, product_name, quantity, unit_price, line_total, product_type")
    .eq("contract_id", contract.id)
    .order("sort_order");

  if (itemsError) {
    throw new Error(`Failed to load Contract line items: ${itemsError.message}`);
  }

  const mappedItems: ContractItem[] = (items ?? []).map((row) => ({
    id: row.id,
    productName: row.product_name,
    quantity: row.quantity,
    unitPrice: row.unit_price,
    lineTotal: row.line_total,
    productType: row.product_type,
  }));

  return {
    id: contract.id,
    opportunityId: contract.opportunity_id,
    contractNumber: contract.contract_number,
    status: contract.status,
    currency: contract.currency,
    totalValue: contract.total_value,
    signedAt: contract.signed_at,
    signedByName: contract.signed_by_name,
    createdAt: contract.created_at,
    items: mappedItems,
  };
}
