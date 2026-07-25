/**
 * Activities & Tasks (CRM Core phase, Milestone 4) — a generic,
 * owner-polymorphic engine, sibling to the Document Checklist Engine
 * (SRS-026). Every type/query/action here is parameterized by
 * `ownerType`/`ownerId` and used identically for Lead and Opportunity
 * this round (proven with zero duplication in the verification round —
 * the exact same `activities.create_activity()` call created an Activity
 * on a Lead and, with only the owner_type string changed, on an
 * Opportunity). Any future module (Student, Immigration Case, Employee,
 * Partner) adopts this with zero schema or function changes, mirroring
 * how Education adopted the Checklist Engine after Immigration.
 */

export type ActivityType = "call" | "email" | "meeting" | "follow_up" | "note" | "task";
export type ActivityStatus = "pending" | "completed" | "cancelled";

export interface Activity {
  id: string;
  ownerType: string;
  ownerId: string;
  activityType: ActivityType;
  subject: string;
  description: string | null;
  dueAt: string | null;
  status: ActivityStatus;
  assignedTo: string | null;
  completedAt: string | null;
  completedBy: string | null;
  cancelledReason: string | null;
  createdAt: string;
}

export const ACTIVITY_TYPE_LABEL: Record<ActivityType, string> = {
  call: "Call",
  email: "Email",
  meeting: "Meeting",
  follow_up: "Follow-up",
  note: "Note",
  task: "Task",
};

export const ACTIVITY_STATUS_LABEL: Record<ActivityStatus, string> = {
  pending: "Pending",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const ACTIVITY_STATUS_BADGE_VARIANT: Record<
  ActivityStatus,
  "neutral" | "info" | "primary" | "success" | "danger" | "warning"
> = {
  pending: "info",
  completed: "success",
  cancelled: "neutral",
};
