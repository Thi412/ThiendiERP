/**
 * HR Foundation (Milestone 13). "Employee" and "Role" are NOT new
 * concepts here — core.users already carries employee_code/first_name/
 * last_name/date_of_birth/gender, and core.roles + core.permissions +
 * core.role_permissions IS the Role system, in place since Phase 1. This
 * module adds only what's genuinely new: Department, Leave, Performance.
 */

export type LeaveType = "annual" | "sick" | "unpaid" | "other";
export type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled";
export type PerformanceReviewStatus = "draft" | "submitted" | "acknowledged";

export interface Department {
  id: string;
  name: string;
  headUserId: string | null;
  status: "active" | "inactive";
  createdAt: string;
}

export interface LeaveRequest {
  id: string;
  userId: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  reason: string | null;
  status: LeaveStatus;
  approvedBy: string | null;
  approvedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

export interface PerformanceReview {
  id: string;
  userId: string;
  reviewerId: string;
  reviewPeriod: string;
  rating: number | null;
  comments: string | null;
  status: PerformanceReviewStatus;
  acknowledgedAt: string | null;
  createdAt: string;
}

export const LEAVE_TYPE_LABEL: Record<LeaveType, string> = {
  annual: "Annual",
  sick: "Sick",
  unpaid: "Unpaid",
  other: "Other",
};

export const LEAVE_STATUS_BADGE_VARIANT: Record<
  LeaveStatus,
  "neutral" | "info" | "primary" | "success" | "danger" | "warning"
> = {
  pending: "warning",
  approved: "success",
  rejected: "danger",
  cancelled: "neutral",
};

export const PERFORMANCE_STATUS_BADGE_VARIANT: Record<
  PerformanceReviewStatus,
  "neutral" | "info" | "primary" | "success" | "danger" | "warning"
> = {
  draft: "neutral",
  submitted: "info",
  acknowledged: "success",
};
