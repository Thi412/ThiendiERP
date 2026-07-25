import Link from "next/link";
import type { Activity } from "@/features/activities/types";
import { ACTIVITY_TYPE_LABEL } from "@/features/activities/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";

const OWNER_TYPE_LINK: Record<string, (id: string) => string> = {
  lead: (id) => `/crm/${id}`,
  opportunity: (id) => `/crm/opportunities/${id}`,
};

function isOverdue(dueAt: string | null): boolean {
  return dueAt !== null && new Date(dueAt) < new Date();
}

/**
 * "My Tasks Today" — CRM Core phase, Milestone 4's Dashboard follow-up.
 * Reads getMyDueActivities() (features/activities/queries.ts), which
 * queries across EVERY owner_type at once — the same generic engine
 * powering Lead's and Opportunity's own Activities sections, here
 * aggregated instead of scoped to one owner. Once a future module
 * (Student, Immigration Case, ...) starts creating its own Activities,
 * this widget picks them up automatically, with no changes needed here.
 */
export function MyTasksCard({ activities }: { activities: Activity[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>My Tasks Today</CardTitle>
      </CardHeader>
      <CardContent>
        {activities.length === 0 ? (
          <EmptyState title="Nothing due" description="No pending Activities are due today or overdue." />
        ) : (
          <ul className="flex flex-col gap-2">
            {activities.map((activity) => {
              const link = OWNER_TYPE_LINK[activity.ownerType]?.(activity.ownerId);
              const overdue = isOverdue(activity.dueAt);
              const content = (
                <div className="flex items-center justify-between rounded-md px-2 py-1.5 text-small hover:bg-neutral-50">
                  <span>
                    <span className="text-caption uppercase text-neutral-500">
                      {ACTIVITY_TYPE_LABEL[activity.activityType]}
                    </span>{" "}
                    {activity.subject}
                  </span>
                  <Badge variant={overdue ? "danger" : "info"}>
                    {activity.dueAt && new Date(activity.dueAt).toLocaleString()}
                  </Badge>
                </div>
              );
              return <li key={activity.id}>{link ? <Link href={link}>{content}</Link> : content}</li>;
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
