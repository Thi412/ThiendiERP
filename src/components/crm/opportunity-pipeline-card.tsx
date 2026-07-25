"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Opportunity } from "@/features/crm/types";
import { OPEN_OPPORTUNITY_STATUSES, OPPORTUNITY_STATUS_LABEL } from "@/features/crm/types";
import { markOpportunityLost, markOpportunityWon, updateOpportunityStage } from "@/features/crm/actions";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

function formatCurrency(amount: number | null, currency: string) {
  if (amount === null) return "—";
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency }).format(amount);
}

/**
 * Pipeline Board card — SRS-011 (amended) §8: "Kéo Card" (drag a card
 * between columns). This round uses an explicit "Move to..." dropdown
 * instead of real drag-and-drop (no DnD library is part of this
 * codebase yet) — same mechanism, different interaction, and swappable
 * later without touching features/crm/actions.ts at all.
 */
export function OpportunityPipelineCard({ opportunity }: { opportunity: Opportunity }) {
  const [isPending, startTransition] = useTransition();
  const [losing, setLosing] = useState(false);
  const [lostReason, setLostReason] = useState("");
  const { toast } = useToast();
  const router = useRouter();

  function runAction(action: () => Promise<{ success: boolean; error?: string }>, successMessage: string) {
    startTransition(async () => {
      const result = await action();
      if (result.success) {
        toast({ title: successMessage, variant: "success" });
        setLosing(false);
        setLostReason("");
        router.refresh();
      } else {
        toast({ title: "Action failed", description: result.error, variant: "danger" });
      }
    });
  }

  const isOpen = OPEN_OPPORTUNITY_STATUSES.includes(opportunity.status);

  return (
    <Card className="flex flex-col gap-2">
      <CardContent className="flex flex-col gap-2 p-3">
        <Link href={`/crm/opportunities/${opportunity.id}`} className="font-medium text-primary hover:underline">
          {opportunity.name}
        </Link>
        <p className="text-small text-neutral-500">
          {formatCurrency(opportunity.estimatedValue, opportunity.currency)} · {opportunity.probability}%
        </p>

        {isOpen && !losing && (
          <div className="flex flex-col gap-2">
            <select
              value={opportunity.status}
              disabled={isPending}
              onChange={(e) =>
                runAction(
                  () =>
                    updateOpportunityStage(
                      opportunity.id,
                      e.target.value as "open" | "proposal" | "negotiation" | "verbal_agreement",
                    ),
                  "Stage updated",
                )
              }
              className="h-8 rounded-md border border-border bg-background px-2 text-caption outline-none focus:ring-2 focus:ring-primary"
            >
              {OPEN_OPPORTUNITY_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {OPPORTUNITY_STATUS_LABEL[status]}
                </option>
              ))}
            </select>

            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={isPending}
                onClick={() => runAction(() => markOpportunityWon(opportunity.id), "Marked Won")}
              >
                Won
              </Button>
              <Button size="sm" variant="outline" disabled={isPending} onClick={() => setLosing(true)}>
                Lost
              </Button>
            </div>
          </div>
        )}

        {losing && (
          <div className="flex flex-col gap-2">
            <textarea
              value={lostReason}
              onChange={(e) => setLostReason(e.target.value)}
              placeholder="Reason this was lost..."
              rows={2}
              className="rounded-md border border-border bg-background px-2 py-1 text-caption outline-none focus:ring-2 focus:ring-primary"
            />
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="danger"
                disabled={isPending}
                onClick={() => runAction(() => markOpportunityLost(opportunity.id, lostReason), "Marked Lost")}
              >
                Confirm
              </Button>
              <Button size="sm" variant="ghost" disabled={isPending} onClick={() => setLosing(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
