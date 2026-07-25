"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Activity } from "@/features/activities/types";
import { ACTIVITY_TYPE_LABEL, ACTIVITY_STATUS_LABEL, ACTIVITY_STATUS_BADGE_VARIANT } from "@/features/activities/types";
import { completeActivity, cancelActivity } from "@/features/activities/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

function isOverdue(dueAt: string | null): boolean {
  return dueAt !== null && new Date(dueAt) < new Date();
}

export function ActivityRow({ activity, revalidatePathTarget }: { activity: Activity; revalidatePathTarget: string }) {
  const [isPending, startTransition] = useTransition();
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const { toast } = useToast();
  const router = useRouter();

  function runAction(action: () => Promise<{ success: boolean; error?: string }>, message: string) {
    startTransition(async () => {
      const result = await action();
      if (result.success) {
        toast({ title: message, variant: "success" });
        setCancelling(false);
        router.refresh();
      } else {
        toast({ title: "Action failed", description: result.error, variant: "danger" });
      }
    });
  }

  const overdue = activity.status === "pending" && isOverdue(activity.dueAt);

  return (
    <div className="flex flex-col gap-2 border-b border-border py-3 last:border-b-0">
      <div className="flex items-center justify-between">
        <div>
          <span className="text-caption uppercase tracking-wide text-neutral-500">
            {ACTIVITY_TYPE_LABEL[activity.activityType]}
          </span>
          <p className="font-medium">{activity.subject}</p>
          {activity.dueAt && (
            <span className={overdue ? "text-caption text-danger" : "text-caption text-neutral-500"}>
              {overdue ? "Overdue: " : "Due "}
              {new Date(activity.dueAt).toLocaleString()}
            </span>
          )}
        </div>
        <Badge variant={ACTIVITY_STATUS_BADGE_VARIANT[activity.status]}>
          {ACTIVITY_STATUS_LABEL[activity.status]}
        </Badge>
      </div>

      {activity.description && <p className="text-small text-neutral-700">{activity.description}</p>}
      {activity.cancelledReason && <p className="text-small text-danger">Cancelled: {activity.cancelledReason}</p>}

      {activity.status === "pending" && !cancelling && (
        <div className="flex gap-2">
          <Button
            size="sm"
            disabled={isPending}
            onClick={() => runAction(() => completeActivity(activity.id, revalidatePathTarget), "Completed")}
          >
            Complete
          </Button>
          <Button size="sm" variant="outline" disabled={isPending} onClick={() => setCancelling(true)}>
            Cancel
          </Button>
        </div>
      )}

      {cancelling && (
        <div className="flex flex-col gap-2">
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for cancelling..."
            className="rounded-md border border-border bg-background px-2 py-1 text-small outline-none focus:ring-2 focus:ring-primary"
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="danger"
              disabled={isPending || !reason.trim()}
              onClick={() => runAction(() => cancelActivity(activity.id, reason, revalidatePathTarget), "Cancelled")}
            >
              Confirm cancel
            </Button>
            <Button size="sm" variant="ghost" disabled={isPending} onClick={() => setCancelling(false)}>
              Back
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
