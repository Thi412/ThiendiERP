/**
 * Education domain types. Students are created only inside
 * education.handle_contract_signed() (migration 031), called exclusively
 * by the Event Bus dispatcher — never by a Server Action. Status
 * transitions (Milestone 8, Student Management) ARE a real Server Action
 * (education.update_student_status()), the first mutation this module
 * ever gained beyond its original read-only ContractSigned-subscriber
 * shape.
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
