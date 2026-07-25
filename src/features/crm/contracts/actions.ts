"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { SignContractSchema } from "./schemas";

export interface ContractActionResult {
  success: boolean;
  error?: string;
}

/**
 * Every function here delegates entirely to its matching Postgres function
 * (migration 022) — each of which now has its own explicit permission
 * check (crm.contract.submit_approval / .approve / .send / .sign), a fix
 * that came out of real testing: RLS alone only gated on the coarser
 * crm.contract.view, which meant anyone who could see a Contract could
 * also drive every transition on it. See migration 022's comments.
 */

export async function submitContractForApproval(contractId: string, opportunityId: string): Promise<ContractActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.schema("crm").rpc("submit_contract_for_approval", { p_contract_id: contractId });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/crm/opportunities/${opportunityId}`);
  return { success: true };
}

export async function approveContract(contractId: string, opportunityId: string): Promise<ContractActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.schema("crm").rpc("approve_contract", { p_contract_id: contractId });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/crm/opportunities/${opportunityId}`);
  return { success: true };
}

export async function sendContract(contractId: string, opportunityId: string): Promise<ContractActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.schema("crm").rpc("send_contract", { p_contract_id: contractId });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/crm/opportunities/${opportunityId}`);
  return { success: true };
}

/**
 * The endpoint of the whole canonical lifecycle
 * (PROJECT_DOCUMENTATION.md §7). Signing publishes `ContractSigned` inside
 * crm.mark_contract_signed() itself — this action does not, and must
 * never, create an Invoice/Student/Immigration Case here or anywhere else
 * in CRM (PROJECT_DOCUMENTATION.md §7.3, §6).
 */
export async function signContract(
  contractId: string,
  opportunityId: string,
  signedByName: string,
): Promise<ContractActionResult> {
  const parsed = SignContractSchema.safeParse({ contractId, signedByName });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .schema("crm")
    .rpc("mark_contract_signed", { p_contract_id: contractId, p_signed_by_name: signedByName });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/crm/opportunities/${opportunityId}`);
  return { success: true };
}
