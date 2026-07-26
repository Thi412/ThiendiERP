"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createCampaign, updateCampaignStatus } from "@/features/marketing/actions";
import type { CampaignChannel, CampaignStatus } from "@/features/marketing/types";
import { CAMPAIGN_CHANNEL_LABEL, CAMPAIGN_STATUS_LABEL } from "@/features/marketing/types";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

const CHANNELS: CampaignChannel[] = ["facebook", "tiktok", "google", "email", "event", "referral", "other"];

export function CreateCampaignForm() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [channel, setChannel] = useState<CampaignChannel>("facebook");
  const [utmCampaign, setUtmCampaign] = useState("");
  const [budget, setBudget] = useState("");
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;

    startTransition(async () => {
      const result = await createCampaign({
        name,
        channel,
        utmCampaign: utmCampaign || undefined,
        budget: budget ? Number(budget) : undefined,
      });
      if (result.success) {
        toast({ title: "Campaign created", variant: "success" });
        setName("");
        setUtmCampaign("");
        setBudget("");
        setOpen(false);
        router.refresh();
      } else {
        toast({ title: "Could not create Campaign", description: result.error, variant: "danger" });
      }
    });
  }

  if (!open) {
    return (
      <Button size="sm" onClick={() => setOpen(true)}>
        New Campaign
      </Button>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2 rounded-md border border-border p-4">
      <div className="flex flex-col gap-1">
        <label className="text-caption text-neutral-500">Name</label>
        <Input value={name} onChange={(e) => setName(e.target.value)} className="w-56" />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-caption text-neutral-500">Channel</label>
        <select
          value={channel}
          onChange={(e) => setChannel(e.target.value as CampaignChannel)}
          className="h-9 rounded-md border border-border bg-background px-3 text-small outline-none focus:ring-2 focus:ring-primary"
        >
          {CHANNELS.map((c) => (
            <option key={c} value={c}>
              {CAMPAIGN_CHANNEL_LABEL[c]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-caption text-neutral-500">UTM campaign</label>
        <Input value={utmCampaign} onChange={(e) => setUtmCampaign(e.target.value)} className="w-40" />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-caption text-neutral-500">Budget</label>
        <Input type="number" min="0" value={budget} onChange={(e) => setBudget(e.target.value)} className="w-32" />
      </div>
      <Button type="submit" size="sm" disabled={isPending || !name.trim()}>
        {isPending ? "Creating..." : "Create"}
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
        Cancel
      </Button>
    </form>
  );
}

const NEXT_STATUS: Partial<Record<CampaignStatus, CampaignStatus>> = {
  draft: "active",
  active: "paused",
  paused: "active",
};

export function CampaignStatusControl({ campaignId, status }: { campaignId: string; status: CampaignStatus }) {
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  if (status === "completed") return null;
  const nextStatus = NEXT_STATUS[status];

  function transition(target: CampaignStatus) {
    startTransition(async () => {
      const result = await updateCampaignStatus(campaignId, target);
      if (result.success) {
        toast({ title: "Campaign updated", variant: "success" });
        router.refresh();
      } else {
        toast({ title: "Could not update Campaign", description: result.error, variant: "danger" });
      }
    });
  }

  return (
    <div className="flex gap-2">
      {nextStatus && (
        <Button size="sm" disabled={isPending} onClick={() => transition(nextStatus)}>
          Mark {CAMPAIGN_STATUS_LABEL[nextStatus]}
        </Button>
      )}
      <Button size="sm" variant="outline" disabled={isPending} onClick={() => transition("completed")}>
        Mark Completed
      </Button>
    </div>
  );
}
