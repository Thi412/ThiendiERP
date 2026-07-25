/**
 * Education domain types — the second module built entirely as a
 * ContractSigned event subscriber (SRS-017 §2a, amended). Same read-only
 * shape as features/finance/types.ts: no Server Actions create a Student
 * here — that only happens inside education.handle_contract_signed()
 * (migration 031), called exclusively by the Event Bus dispatcher.
 */

export type StudentStatus = "enrolled" | "active" | "completed" | "withdrawn";

export interface Enrollment {
  id: string;
  courseName: string;
  status: "enrolled" | "in_progress" | "completed" | "withdrawn";
}

export interface Student {
  id: string;
  opportunityId: string;
  contractId: string;
  studentCode: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  status: StudentStatus;
  enrolledAt: string;
  enrollments: Enrollment[];
}

export const STUDENT_STATUS_LABEL: Record<StudentStatus, string> = {
  enrolled: "Enrolled",
  active: "Active",
  completed: "Completed",
  withdrawn: "Withdrawn",
};

export const STUDENT_STATUS_BADGE_VARIANT: Record<
  StudentStatus,
  "neutral" | "info" | "primary" | "success" | "danger" | "warning"
> = {
  enrolled: "info",
  active: "success",
  completed: "success",
  withdrawn: "danger",
};
