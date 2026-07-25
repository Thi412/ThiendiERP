"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { SignContractSchema } from "./schemas";

export interface ContractActionResult {
  success: boolean;
  error?: string;
}

function freshCorrelationId(): string | null {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : null;
}

/**
 * Every function here delegates entirely to its matching Postgres function
 * (migrations 022/067/069) — each with its own explicit permission check.
 * activateContract()/completeContract()/cancelContract() are new this
 * round (Milestone 7, Contract Lifecycle) — signed/active/completed/
 * cancelled were previously unreachable states in the schema's own CHECK
 * constraint. expired/terminated remain deliberately unwired pending a
 * real business trigger.
 */

export async function submitContractForApproval(contractId: string, opportunityId: string): Promise<ContractActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.schema("crm").rpc("submit_contract_for_approval", {
    p_contract_id: contractId,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/crm/opportunities/${opportunityId}`);
  return { success: true };
}

export async function approveContract(contractId: string, opportunityId: string): Promise<ContractActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.schema("crm").rpc("approve_contract", {
    p_contract_id: contractId,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/crm/opportunities/${opportunityId}`);
  return { success: true };
}

export async function sendContract(contractId: string, opportunityId: string): Promise<ContractActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.schema("crm").rpc("send_contract", {
    p_contract_id: contractId,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/crm/opportunities/${opportunityId}`);
  return { success: true };
}

/**
 * The endpoint of the canonical Lead->Contract lifecycle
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
  const { error } = await supabase.schema("crm").rpc("mark_contract_signed", {
    p_contract_id: contractId,
    p_signed_by_name: signedByName,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/crm/opportunities/${opportunityId}`);
  return { success: true };
}

export async function activateContract(contractId: string, opportunityId: string): Promise<ContractActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.schema("crm").rpc("activate_contract", {
    p_contract_id: contractId,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/crm/opportunities/${opportunityId}`);
  return { success: true };
}

export async function completeContract(contractId: string, opportunityId: string): Promise<ContractActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.schema("crm").rpc("complete_contract", {
    p_contract_id: contractId,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/crm/opportunities/${opportunityId}`);
  return { success: true };
}

export async function cancelContract(
  contractId: string,
  opportunityId: string,
  reason: string,
): Promise<ContractActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.schema("crm").rpc("cancel_contract", {
    p_contract_id: contractId,
    p_reason: reason,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/crm/opportunities/${opportunityId}`);
  return { success: true };
}
