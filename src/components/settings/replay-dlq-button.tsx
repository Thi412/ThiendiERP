"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { replayDeadLetterEvent } from "@/features/settings/event-bus";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

export function ReplayDlqButton({ dlqId }: { dlqId: string }) {
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function handleReplay() {
    startTransition(async () => {
      const result = await replayDeadLetterEvent(dlqId);
      if (result.success) {
        toast({ title: "Event queued for replay", variant: "success" });
        router.refresh();
      } else {
        toast({ title: "Replay failed", description: result.error, variant: "danger" });
      }
    });
  }

  return (
    <Button size="sm" variant="outline" disabled={isPending} onClick={handleReplay}>
      {isPending ? "Replaying..." : "Replay"}
    </Button>
  );
}
