"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireCurrentUserContext } from "@/lib/auth/current-user-context";
import type { LeaveType } from "./types";

export interface HrActionResult {
  success: boolean;
  error?: string;
  id?: string;
}

function freshCorrelationId(): string | null {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : null;
}

export async function createDepartment(name: string, headUserId?: string): Promise<HrActionResult> {
  const context = await requireCurrentUserContext();
  if (!context.branchId) {
    return { success: false, error: "Your account has no assigned branch yet — ask an admin to assign one." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.schema("hr").rpc("create_department", {
    p_name: name,
    p_head_user_id: headUserId || null,
    p_company_id: context.companyId,
    p_branch_id: context.branchId,
    p_correlation_id: freshCorrelationId(),
  });

  if (error || !data) {
    return { success: false, error: error?.message ?? "Could not create this Department." };
  }

  revalidatePath("/hr");
  return { success: true, id: data };
}

export async function submitLeaveRequest(input: {
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  reason?: string;
}): Promise<HrActionResult> {
  const context = await requireCurrentUserContext();
  if (!context.branchId) {
    return { success: false, error: "Your account has no assigned branch yet — ask an admin to assign one." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.schema("hr").rpc("submit_leave_request", {
    p_leave_type: input.leaveType,
    p_start_date: input.startDate,
    p_end_date: input.endDate,
    p_reason: input.reason || null,
    p_company_id: context.companyId,
    p_branch_id: context.branchId,
    p_correlation_id: freshCorrelationId(),
  });

  if (error || !data) {
    return { success: false, error: error?.message ?? "Could not submit this Leave request." };
  }

  revalidatePath("/hr");
  return { success: true, id: data };
}

export async function decideLeaveRequest(
  leaveId: string,
  approve: boolean,
  rejectionReason?: string,
): Promise<HrActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.schema("hr").rpc("decide_leave_request", {
    p_leave_id: leaveId,
    p_approve: approve,
    p_rejection_reason: rejectionReason || null,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/hr");
  return { success: true };
}

export async function cancelLeaveRequest(leaveId: string): Promise<HrActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.schema("hr").rpc("cancel_leave_request", {
    p_leave_id: leaveId,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/hr");
  return { success: true };
}

export async function createPerformanceReview(input: {
  userId: string;
  reviewPeriod: string;
  rating?: number;
  comments?: string;
}): Promise<HrActionResult> {
  const context = await requireCurrentUserContext();
  if (!context.branchId) {
    return { success: false, error: "Your account has no assigned branch yet — ask an admin to assign one." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.schema("hr").rpc("create_performance_review", {
    p_user_id: input.userId,
    p_review_period: input.reviewPeriod,
    p_rating: input.rating ?? null,
    p_comments: input.comments || null,
    p_company_id: context.companyId,
    p_branch_id: context.branchId,
    p_correlation_id: freshCorrelationId(),
  });

  if (error || !data) {
    return { success: false, error: error?.message ?? "Could not create this Performance Review." };
  }

  revalidatePath("/hr");
  return { success: true, id: data };
}

export async function submitPerformanceReview(reviewId: string): Promise<HrActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.schema("hr").rpc("submit_performance_review", {
    p_review_id: reviewId,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/hr");
  return { success: true };
}

export async function acknowledgePerformanceReview(reviewId: string): Promise<HrActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.schema("hr").rpc("acknowledge_performance_review", {
    p_review_id: reviewId,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/hr");
  return { success: true };
}
