"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reassignLead } from "@/features/crm/actions";
import type { AssignableUser } from "@/features/crm/queries";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

/**
 * Lead reassignment — CRM Core phase, Milestone 2. Only rendered for
 * users holding `crm.lead.reassign` (checked server-side by the page
 * before this component is even mounted — see the Lead Detail page).
 * Delegates entirely to `crm.reassign_lead()` (migration 056), which
 * checks the permission itself too, writes an audit log entry, and
 * publishes `LeadReassigned`.
 */
export function LeadReassignForm({
  leadId,
  currentAssignedTo,
  users,
}: {
  leadId: string;
  currentAssignedTo: string | null;
  users: AssignableUser[];
}) {
  const [selected, setSelected] = useState(currentAssignedTo ?? "");
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function handleReassign() {
    if (!selected || selected === currentAssignedTo) return;

    startTransition(async () => {
      const result = await reassignLead(leadId, selected);
      if (result.success) {
        toast({ title: "Lead reassigned", variant: "success" });
        router.refresh();
      } else {
        toast({ title: "Could not reassign", description: result.error, variant: "danger" });
      }
    });
  }

  return (
    <div className="flex items-center gap-2">
      <select
        value={selected}
        onChange={(e) => setSelected(e.target.value)}
        className="h-9 rounded-md border border-border bg-background px-3 text-small outline-none focus:ring-2 focus:ring-primary"
      >
        {users.map((user) => (
          <option key={user.id} value={user.id}>
            {user.fullName ?? user.email}
          </option>
        ))}
      </select>
      <Button
        size="sm"
        variant="outline"
        disabled={isPending || !selected || selected === currentAssignedTo}
        onClick={handleReassign}
      >
        {isPending ? "Reassigning..." : "Reassign"}
      </Button>
    </div>
  );
}
