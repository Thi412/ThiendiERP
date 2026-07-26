import { createClient } from "@/lib/supabase/server";
import type { Department, LeaveRequest, PerformanceReview } from "./types";

function toDepartment(row: {
  id: string;
  name: string;
  head_user_id: string | null;
  status: Department["status"];
  created_at: string;
}): Department {
  return { id: row.id, name: row.name, headUserId: row.head_user_id, status: row.status, createdAt: row.created_at };
}

export async function getDepartments(): Promise<Department[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("hr")
    .from("departments")
    .select("id, name, head_user_id, status, created_at")
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to load Departments: ${error.message}`);
  return (data ?? []).map(toDepartment);
}

function toLeaveRequest(row: {
  id: string;
  user_id: string;
  leave_type: LeaveRequest["leaveType"];
  start_date: string;
  end_date: string;
  reason: string | null;
  status: LeaveRequest["status"];
  approved_by: string | null;
  approved_at: string | null;
  rejection_reason: string | null;
  created_at: string;
}): LeaveRequest {
  return {
    id: row.id,
    userId: row.user_id,
    leaveType: row.leave_type,
    startDate: row.start_date,
    endDate: row.end_date,
    reason: row.reason,
    status: row.status,
    approvedBy: row.approved_by,
    approvedAt: row.approved_at,
    rejectionReason: row.rejection_reason,
    createdAt: row.created_at,
  };
}

const LEAVE_COLUMNS =
  "id, user_id, leave_type, start_date, end_date, reason, status, approved_by, approved_at, rejection_reason, created_at";

export async function getLeaveRequests(): Promise<LeaveRequest[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("hr")
    .from("leave_requests")
    .select(LEAVE_COLUMNS)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to load Leave requests: ${error.message}`);
  return (data ?? []).map(toLeaveRequest);
}

function toPerformanceReview(row: {
  id: string;
  user_id: string;
  reviewer_id: string;
  review_period: string;
  rating: number | null;
  comments: string | null;
  status: PerformanceReview["status"];
  acknowledged_at: string | null;
  created_at: string;
}): PerformanceReview {
  return {
    id: row.id,
    userId: row.user_id,
    reviewerId: row.reviewer_id,
    reviewPeriod: row.review_period,
    rating: row.rating,
    comments: row.comments,
    status: row.status,
    acknowledgedAt: row.acknowledged_at,
    createdAt: row.created_at,
  };
}

const PERFORMANCE_COLUMNS =
  "id, user_id, reviewer_id, review_period, rating, comments, status, acknowledged_at, created_at";

export async function getPerformanceReviews(): Promise<PerformanceReview[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("hr")
    .from("performance_reviews")
    .select(PERFORMANCE_COLUMNS)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to load Performance Reviews: ${error.message}`);
  return (data ?? []).map(toPerformanceReview);
}
