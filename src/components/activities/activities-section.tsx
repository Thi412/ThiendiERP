import type { Activity } from "@/features/activities/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ActivityRow } from "./activity-row";
import { CreateActivityForm } from "./create-activity-form";

/**
 * Activities & Tasks section — CRM Core phase, Milestone 4. THE generic
 * component: identical on Lead Detail and Opportunity Detail (only
 * `ownerType`/`ownerId` differ), directly addressing
 * CRM_CORE_REVIEW.md's code-duplication finding (#8) — Activities was
 * designed generically from day one rather than becoming a third
 * copy-pasted pair alongside Lead's and Opportunity's own reassignment/
 * meta-editor/history components. Mirrors ChecklistCard's own
 * `owner_type`/`owner_id` prop pattern (components/documents/checklist-card.tsx).
 */
export function ActivitiesSection({
  ownerType,
  ownerId,
  activities,
  revalidatePathTarget,
}: {
  ownerType: string;
  ownerId: string;
  activities: Activity[];
  revalidatePathTarget: string;
}) {
  const pendingCount = activities.filter((a) => a.status === "pending").length;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Activities & Tasks</CardTitle>
        <span className="text-small text-neutral-500">{pendingCount} pending</span>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <CreateActivityForm ownerType={ownerType} ownerId={ownerId} revalidatePathTarget={revalidatePathTarget} />

        {activities.length === 0 ? (
          <p className="text-small text-neutral-500">No Activities yet.</p>
        ) : (
          <div>
            {activities.map((activity) => (
              <ActivityRow key={activity.id} activity={activity} revalidatePathTarget={revalidatePathTarget} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
