"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createPartner } from "@/features/partners/actions";
import type { PartnerType } from "@/features/partners/types";
import { PARTNER_TYPE_LABEL } from "@/features/partners/types";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

const TYPES: PartnerType[] = ["agent", "referral_source", "affiliate", "other"];

export function CreatePartnerForm() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [partnerType, setPartnerType] = useState<PartnerType>("agent");
  const [contactEmail, setContactEmail] = useState("");
  const [commissionRate, setCommissionRate] = useState("0");
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;

    startTransition(async () => {
      const result = await createPartner({
        partnerType,
        name,
        contactEmail: contactEmail || undefined,
        defaultCommissionRate: Number(commissionRate) || 0,
      });
      if (result.success) {
        toast({ title: "Partner created", variant: "success" });
        setName("");
        setContactEmail("");
        setOpen(false);
        router.refresh();
      } else {
        toast({ title: "Could not create Partner", description: result.error, variant: "danger" });
      }
    });
  }

  if (!open) {
    return (
      <Button size="sm" onClick={() => setOpen(true)}>
        New Partner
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
        <label className="text-caption text-neutral-500">Type</label>
        <select
          value={partnerType}
          onChange={(e) => setPartnerType(e.target.value as PartnerType)}
          className="h-9 rounded-md border border-border bg-background px-3 text-small outline-none focus:ring-2 focus:ring-primary"
        >
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {PARTNER_TYPE_LABEL[t]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-caption text-neutral-500">Contact email</label>
        <Input value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} className="w-48" />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-caption text-neutral-500">Default commission %</label>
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
      <Button type="submit" size="sm" disabled={isPending || !name.trim()}>
        {isPending ? "Creating..." : "Create"}
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
        Cancel
      </Button>
    </form>
  );
}
