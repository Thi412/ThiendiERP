"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { qualifyLead } from "@/features/crm/actions";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

/**
 * Qualify Lead — SRS-009 (amended). The one button in the whole Phase 2
 * slice that actually exercises the canonical lifecycle transition
 * (PROJECT_DOCUMENTATION.md §7.2): clicking this calls crm.qualify_lead(),
 * which creates exactly one Opportunity in the same transaction.
 */
export function QualifyLeadButton({ leadId }: { leadId: string }) {
  const [isPending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const { toast } = useToast();
  const router = useRouter();

  function handleQualify() {
    startTransition(async () => {
      const result = await qualifyLead(leadId);

      if (result.success) {
        toast({
          title: "Lead qualified",
          description: "An Opportunity has been created automatically.",
          variant: "success",
        });
        router.refresh();
      } else {
        toast({ title: "Could not qualify Lead", description: result.error, variant: "danger" });
      }

      setConfirming(false);
    });
  }

  if (confirming) {
    return (
      <div className="flex items-center gap-2">
        <span className="text-small text-neutral-700">Create an Opportunity for this Lead?</span>
        <Button size="sm" onClick={handleQualify} disabled={isPending}>
          {isPending ? "Qualifying..." : "Confirm"}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setConfirming(false)} disabled={isPending}>
          Cancel
        </Button>
      </div>
    );
  }

  return <Button onClick={() => setConfirming(true)}>Qualify Lead</Button>;
}
