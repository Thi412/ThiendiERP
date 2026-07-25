"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateOpportunityMeta } from "@/features/crm/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";

export function OpportunityNotesEditor({ opportunityId, notes }: { opportunityId: string; notes: string | null }) {
  const [value, setValue] = useState(notes ?? "");
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function save() {
    startTransition(async () => {
      const result = await updateOpportunityMeta(opportunityId, { notes: value });
      if (result.success) {
        toast({ title: "Notes saved", variant: "success" });
        router.refresh();
      } else {
        toast({ title: "Could not save notes", description: result.error, variant: "danger" });
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-small font-medium">Notes</span>
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        rows={3}
        className="rounded-md border border-border bg-background px-3 py-2 text-small outline-none focus:ring-2 focus:ring-primary"
      />
      <Button size="sm" variant="outline" disabled={isPending} onClick={save} className="self-start">
        Save notes
      </Button>
    </div>
  );
}

export function OpportunityCloseDateEditor({
  opportunityId,
  expectedCloseDate,
}: {
  opportunityId: string;
  expectedCloseDate: string | null;
}) {
  const [value, setValue] = useState(expectedCloseDate ?? "");
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function save() {
    startTransition(async () => {
      const result = await updateOpportunityMeta(opportunityId, { expectedCloseDate: value || null });
      if (result.success) {
        toast({ title: "Expected close date saved", variant: "success" });
        router.refresh();
      } else {
        toast({ title: "Could not save date", description: result.error, variant: "danger" });
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-small font-medium">Expected close date</span>
      <div className="flex gap-2">
        <Input type="date" value={value} onChange={(e) => setValue(e.target.value)} className="max-w-48" />
        <Button size="sm" variant="outline" disabled={isPending} onClick={save}>
          Save
        </Button>
      </div>
    </div>
  );
}
