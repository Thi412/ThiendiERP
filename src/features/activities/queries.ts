import { createClient } from "@/lib/supabase/server";
import type { Activity } from "./types";

function toActivity(row: {
  id: string;
  owner_type: string;
  owner_id: string;
  activity_type: Activity["activityType"];
  subject: string;
  description: string | null;
  due_at: string | null;
  status: Activity["status"];
  assigned_to: string | null;
  completed_at: string | null;
  completed_by: string | null;
  cancelled_reason: string | null;
  created_at: string;
}): Activity {
  return {
    id: row.id,
    ownerType: row.owner_type,
    ownerId: row.owner_id,
    activityType: row.activity_type,
    subject: row.subject,
    description: row.description,
    dueAt: row.due_at,
    status: row.status,
    assignedTo: row.assigned_to,
    completedAt: row.completed_at,
    completedBy: row.completed_by,
    cancelledReason: row.cancelled_reason,
    createdAt: row.created_at,
  };
}

const ACTIVITY_COLUMNS =
  "id, owner_type, owner_id, activity_type, subject, description, due_at, status, assigned_to, completed_at, completed_by, cancelled_reason, created_at";

/**
 * Every Activity for one owner (a Lead, an Opportunity, or — once a
 * future module wires it up — anything else) — the single generic read
 * every Activities section in this app uses, regardless of which module
 * it's rendered on.
 */
export async function getActivitiesForOwner(ownerType: string, ownerId: string): Promise<Activity[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .schema("activities")
    .from("activities")
    .select(ACTIVITY_COLUMNS)
    .eq("owner_type", ownerType)
    .eq("owner_id", ownerId)
    .is("deleted_at", null)
    .order("status", { ascending: true })
    .order("due_at", { ascending: true, nullsFirst: false });

  if (error) {
    throw new Error(`Failed to load Activities: ${error.message}`);
  }

  return (data ?? []).map(toActivity);
}

/**
 * "My Tasks Today" — every pending Activity assigned to the current user,
 * due today or overdue, across every owner type. RLS (activities_select)
 * already scopes this to what the caller may see; this just adds the
 * due-date filter on top.
 */
export async function getMyDueActivities(): Promise<Activity[]> {
  const supabase = await createClient();

  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);

  const { data, error } = await supabase
    .schema("activities")
    .from("activities")
    .select(ACTIVITY_COLUMNS)
    .eq("status", "pending")
    .lte("due_at", endOfToday.toISOString())
    .not("due_at", "is", null)
    .is("deleted_at", null)
    .order("due_at", { ascending: true })
    .limit(10);

  if (error) {
    throw new Error(`Failed to load due Activities: ${error.message}`);
  }

  return (data ?? []).map(toActivity);
}
