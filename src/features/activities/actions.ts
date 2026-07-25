"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireCurrentUserContext } from "@/lib/auth/current-user-context";
import type { ActivityType } from "./types";

export interface ActivityActionResult {
  success: boolean;
  error?: string;
  activityId?: string;
}

function freshCorrelationId(): string | null {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : null;
}

/**
 * Create an Activity against any owner — CRM Core phase, Milestone 4.
 * The one function every "New Activity" form in the app calls, regardless
 * of whether it's rendered on a Lead, an Opportunity, or a future
 * module's own detail page.
 */
export async function createActivity(input: {
  ownerType: string;
  ownerId: string;
  activityType: ActivityType;
  subject: string;
  description?: string;
  dueAt?: string | null;
  revalidatePathTarget: string;
}): Promise<ActivityActionResult> {
  const context = await requireCurrentUserContext();

  if (!context.branchId) {
    return { success: false, error: "Your account has no assigned branch yet — ask an admin to assign one." };
  }

  const supabase = await createClient();

  const { data: activityId, error } = await supabase.schema("activities").rpc("create_activity", {
    p_owner_type: input.ownerType,
    p_owner_id: input.ownerId,
    p_activity_type: input.activityType,
    p_subject: input.subject,
    p_description: input.description || null,
    p_due_at: input.dueAt || null,
    p_company_id: context.companyId,
    p_branch_id: context.branchId,
    p_assigned_to: null,
    p_correlation_id: freshCorrelationId(),
  });

  if (error || !activityId) {
    return { success: false, error: error?.message ?? "Could not create this Activity." };
  }

  revalidatePath(input.revalidatePathTarget);
  return { success: true, activityId };
}

export async function completeActivity(
  activityId: string,
  revalidatePathTarget: string,
): Promise<ActivityActionResult> {
  const supabase = await createClient();

  const { error } = await supabase.schema("activities").rpc("complete_activity", {
    p_activity_id: activityId,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(revalidatePathTarget);
  return { success: true };
}

export async function cancelActivity(
  activityId: string,
  reason: string,
  revalidatePathTarget: string,
): Promise<ActivityActionResult> {
  const supabase = await createClient();

  const { error } = await supabase.schema("activities").rpc("cancel_activity", {
    p_activity_id: activityId,
    p_reason: reason,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(revalidatePathTarget);
  return { success: true };
}

export async function reassignActivity(
  activityId: string,
  newAssignedTo: string,
  revalidatePathTarget: string,
): Promise<ActivityActionResult> {
  const supabase = await createClient();

  const { error } = await supabase.schema("activities").rpc("reassign_activity", {
    p_activity_id: activityId,
    p_new_assigned_to: newAssignedTo,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(revalidatePathTarget);
  return { success: true };
}
