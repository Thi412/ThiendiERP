"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { StudentStatus } from "./types";

export interface StudentActionResult {
  success: boolean;
  error?: string;
}

function freshCorrelationId(): string | null {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : null;
}

/**
 * Update a Student's enrollment status — CRM Core phase, Milestone 8.
 * The first mutation this module has ever had beyond the read-only
 * ContractSigned-subscriber shape it started with. Delegates entirely to
 * education.update_student_status() (migration 070), which checks
 * education.student.manage_status itself, requires a reason for
 * withdrawal, and publishes StudentStatusChanged.
 */
export async function updateStudentStatus(
  studentId: string,
  newStatus: StudentStatus,
  reason?: string,
): Promise<StudentActionResult> {
  const supabase = await createClient();

  const { error } = await supabase.schema("education").rpc("update_student_status", {
    p_student_id: studentId,
    p_new_status: newStatus,
    p_reason: reason || null,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/education");
  revalidatePath(`/education/${studentId}`);
  return { success: true };
}
