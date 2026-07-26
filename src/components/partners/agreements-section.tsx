"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Agreement, AgreementStatus } from "@/features/partners/types";
import { AGREEMENT_STATUS_LABEL, AGREEMENT_STATUS_BADGE_VARIANT } from "@/features/partners/types";
import { createAgreement, updateAgreementStatus } from "@/features/partners/actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

const NEXT_STATUS: Partial<Record<AgreementStatus, AgreementStatus>> = {
  draft: "active",
};

function AgreementRow({ agreement, revalidateTarget }: { agreement: Agreement; revalidateTarget: string }) {
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();
  const nextStatus = NEXT_STATUS[agreement.status];
  const isTerminal = agreement.status === "expired" || agreement.status === "terminated";

  function transition(status: AgreementStatus) {
    startTransition(async () => {
      const result = await updateAgreementStatus(agreement.id, status, revalidateTarget);
      if (result.success) {
        toast({ title: "Agreement updated", variant: "success" });
        router.refresh();
      } else {
        toast({ title: "Could not update Agreement", description: result.error, variant: "danger" });
      }
    });
  }

  return (
    <div className="flex flex-col gap-2 border-b border-border py-3 last:border-b-0">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-medium">{agreement.title}</p>
          <p className="text-caption text-neutral-500">
            {agreement.commissionRate}% commission - from {new Date(agreement.startDate).toLocaleDateString()}
            {agreement.endDate && ` to ${new Date(agreement.endDate).toLocaleDateString()}`}
          </p>
        </div>
        <Badge variant={AGREEMENT_STATUS_BADGE_VARIANT[agreement.status]}>
          {AGREEMENT_STATUS_LABEL[agreement.status]}
        </Badge>
      </div>
      {!isTerminal && (
        <div className="flex gap-2">
          {nextStatus && (
            <Button size="sm" disabled={isPending} onClick={() => transition(nextStatus)}>
              Mark {AGREEMENT_STATUS_LABEL[nextStatus]}
            </Button>
          )}
          <Button size="sm" variant="outline" disabled={isPending} onClick={() => transition("terminated")}>
            Terminate
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * Agreements section — CRM Core continuation, Milestone 11. One generic
 * component rendered on both Partner Detail and University Detail, only
 * ownerType (`partnerId` vs `universityId`) differs — same reasoning
 * ActivitiesSection/TimelineSection already established.
 */
export function AgreementsSection({
  agreements,
  partnerId,
  universityId,
  revalidateTarget,
}: {
  agreements: Agreement[];
  partnerId?: string;
  universityId?: string;
  revalidateTarget: string;
}) {
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [commissionRate, setCommissionRate] = useState("0");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;

    startTransition(async () => {
      const result = await createAgreement({
        partnerId,
        universityId,
        title,
        commissionRate: Number(commissionRate) || 0,
        startDate,
      });
      if (result.success) {
        toast({ title: "Agreement created", variant: "success" });
        setTitle("");
        setCreating(false);
        router.refresh();
      } else {
        toast({ title: "Could not create Agreement", description: result.error, variant: "danger" });
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Agreements</CardTitle>
        {!creating && (
          <Button size="sm" onClick={() => setCreating(true)}>
            New Agreement
          </Button>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {creating && (
          <form onSubmit={submit} className="flex flex-wrap items-end gap-2 rounded-md border border-border p-4">
            <div className="flex flex-col gap-1">
              <label className="text-caption text-neutral-500">Title</label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} className="w-56" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-caption text-neutral-500">Commission %</label>
              <Input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={commissionRate}
                onChange={(e) => setCommissionRate(e.target.value)}
                className="w-24"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-caption text-neutral-500">Start date</label>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-40" />
            </div>
            <Button type="submit" size="sm" disabled={isPending || !title.trim()}>
              {isPending ? "Creating..." : "Create"}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setCreating(false)}>
              Cancel
            </Button>
          </form>
        )}

        {agreements.length === 0 ? (
          <p className="text-small text-neutral-500">No Agreements yet.</p>
        ) : (
          <div>
            {agreements.map((a) => (
              <AgreementRow key={a.id} agreement={a} revalidateTarget={revalidateTarget} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
