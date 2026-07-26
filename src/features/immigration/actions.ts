"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { CaseStatus } from "./types";

export interface CaseActionResult {
  success: boolean;
  error?: string;
}

function freshCorrelationId(): string | null {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : null;
}

/**
 * Update a Case's processing status — CRM Core phase, Milestone 9.
 * Delegates entirely to immigration.update_case_status() (migration
 * 071), which checks immigration.case.manage_status itself, requires a
 * reason for on_hold/cancelled/withdrawn/visa_rejected, and publishes
 * ImmigrationCaseStatusChanged.
 */
export async function updateCaseStatus(
  caseId: string,
  newStatus: CaseStatus,
  reason?: string,
): Promise<CaseActionResult> {
  const supabase = await createClient();

  const { error } = await supabase.schema("immigration").rpc("update_case_status", {
    p_case_id: caseId,
    p_new_status: newStatus,
    p_reason: reason || null,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/immigration");
  revalidatePath(`/immigration/${caseId}`);
  return { success: true };
}
