"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createUniversity } from "@/features/partners/actions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

export function CreateUniversityForm() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [country, setCountry] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;

    startTransition(async () => {
      const result = await createUniversity({
        name,
        country: country || undefined,
        contactEmail: contactEmail || undefined,
      });
      if (result.success) {
        toast({ title: "University created", variant: "success" });
        setName("");
        setCountry("");
        setContactEmail("");
        setOpen(false);
        router.refresh();
      } else {
        toast({ title: "Could not create University", description: result.error, variant: "danger" });
      }
    });
  }

  if (!open) {
    return (
      <Button size="sm" onClick={() => setOpen(true)}>
        New University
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
        <label className="text-caption text-neutral-500">Country</label>
        <Input value={country} onChange={(e) => setCountry(e.target.value)} className="w-40" />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-caption text-neutral-500">Contact email</label>
        <Input value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} className="w-48" />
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
