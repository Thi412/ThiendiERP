"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createActivity } from "@/features/activities/actions";
import type { ActivityType } from "@/features/activities/types";
import { ACTIVITY_TYPE_LABEL } from "@/features/activities/types";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

const TYPES: ActivityType[] = ["call", "email", "meeting", "follow_up", "note", "task"];

/**
 * Generic "New Activity" form — CRM Core phase, Milestone 4. Takes
 * ownerType/ownerId as props, exactly like ChecklistCard
 * (components/documents/checklist-card.tsx) does for the Document
 * Checklist Engine — one component, reused verbatim on both Lead and
 * Opportunity Detail (and any future module's own detail page).
 */
export function CreateActivityForm({
  ownerType,
  ownerId,
  revalidatePathTarget,
}: {
  ownerType: string;
  ownerId: string;
  revalidatePathTarget: string;
}) {
  const [activityType, setActivityType] = useState<ActivityType>("task");
  const [subject, setSubject] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!subject.trim()) return;

    startTransition(async () => {
      const result = await createActivity({
        ownerType,
        ownerId,
        activityType,
        subject,
        dueAt: dueAt ? new Date(dueAt).toISOString() : null,
        revalidatePathTarget,
      });

      if (result.success) {
        toast({ title: "Activity created", variant: "success" });
        setSubject("");
        setDueAt("");
        router.refresh();
      } else {
        toast({ title: "Could not create Activity", description: result.error, variant: "danger" });
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-2">
      <div className="flex flex-col gap-1">
        <label className="text-caption text-neutral-500">Type</label>
        <select
          value={activityType}
          onChange={(e) => setActivityType(e.target.value as ActivityType)}
          className="h-9 rounded-md border border-border bg-background px-3 text-small outline-none focus:ring-2 focus:ring-primary"
        >
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {ACTIVITY_TYPE_LABEL[t]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-1 flex-col gap-1">
        <label className="text-caption text-neutral-500">Subject</label>
        <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Follow-up call" />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-caption text-neutral-500">Due</label>
        <Input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} className="w-48" />
      </div>
      <Button type="submit" size="sm" disabled={isPending || !subject.trim()}>
        {isPending ? "Adding..." : "Add"}
      </Button>
    </form>
  );
}
