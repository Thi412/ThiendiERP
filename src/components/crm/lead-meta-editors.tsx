"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateLeadMeta } from "@/features/crm/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";

export function LeadTagsEditor({ leadId, tags }: { leadId: string; tags: string[] }) {
  const [newTag, setNewTag] = useState("");
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function save(nextTags: string[]) {
    startTransition(async () => {
      const result = await updateLeadMeta(leadId, { tags: nextTags });
      if (result.success) {
        router.refresh();
      } else {
        toast({ title: "Could not update tags", description: result.error, variant: "danger" });
      }
    });
  }

  function addTag() {
    const trimmed = newTag.trim();
    if (!trimmed || tags.includes(trimmed)) return;
    save([...tags, trimmed]);
    setNewTag("");
  }

  function removeTag(tag: string) {
    save(tags.filter((t) => t !== tag));
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-small font-medium">Tags</span>
      <div className="flex flex-wrap gap-1">
        {tags.map((tag) => (
          <Badge key={tag} variant="info" className="flex items-center gap-1">
            {tag}
            <button
              type="button"
              onClick={() => removeTag(tag)}
              disabled={isPending}
              className="ml-1 hover:text-danger"
              aria-label={`Remove tag ${tag}`}
            >
              ✕
            </button>
          </Badge>
        ))}
        {tags.length === 0 && <span className="text-small text-neutral-500">No tags yet</span>}
      </div>
      <div className="flex gap-2">
        <Input
          value={newTag}
          onChange={(e) => setNewTag(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addTag();
            }
          }}
          placeholder="Add a tag..."
          className="max-w-48"
        />
        <Button size="sm" variant="outline" disabled={isPending || !newTag.trim()} onClick={addTag}>
          Add
        </Button>
      </div>
    </div>
  );
}

export function LeadFollowUpEditor({ leadId, nextFollowUpAt }: { leadId: string; nextFollowUpAt: string | null }) {
  const [value, setValue] = useState(nextFollowUpAt ? nextFollowUpAt.slice(0, 16) : "");
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function save() {
    startTransition(async () => {
      const result = await updateLeadMeta(leadId, {
        nextFollowUpAt: value ? new Date(value).toISOString() : null,
      });
      if (result.success) {
        toast({ title: "Follow-up updated", variant: "success" });
        router.refresh();
      } else {
        toast({ title: "Could not update follow-up", description: result.error, variant: "danger" });
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-small font-medium">Next follow-up</span>
      <div className="flex gap-2">
        <Input type="datetime-local" value={value} onChange={(e) => setValue(e.target.value)} className="max-w-56" />
        <Button size="sm" variant="outline" disabled={isPending} onClick={save}>
          Save
        </Button>
      </div>
    </div>
  );
}
