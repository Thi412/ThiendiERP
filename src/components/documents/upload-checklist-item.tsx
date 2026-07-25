"use client";

import { useId, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { recordChecklistUpload } from "@/features/documents/actions";
import { buttonVariants } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

/**
 * Real file upload: the browser uploads bytes directly to Supabase Storage
 * (bucket `documents`, migration 050) using the anon-key client — never
 * through a Server Action relaying the file bytes, which would double the
 * upload bandwidth for no benefit. Only the resulting path/metadata is
 * then recorded against the checklist item (features/documents/actions.ts).
 *
 * Uses the plain HTML `<label htmlFor>` + hidden `<input id>` pattern for
 * "click a styled button to open the file picker" — no click-forwarding
 * JS needed, the browser already does this natively.
 */
export function UploadChecklistItem({
  checklistInstanceItemId,
  revalidatePathTarget,
}: {
  checklistInstanceItemId: string;
  revalidatePathTarget: string;
}) {
  const inputId = useId();
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    startTransition(async () => {
      const supabase = createClient();
      const path = `${checklistInstanceItemId}/${Date.now()}-${file.name}`;

      const { error: uploadError } = await supabase.storage.from("documents").upload(path, file);

      if (uploadError) {
        toast({ title: "Upload failed", description: uploadError.message, variant: "danger" });
        return;
      }

      const result = await recordChecklistUpload(
        checklistInstanceItemId,
        path,
        file.name,
        file.type,
        file.size,
        revalidatePathTarget,
      );

      if (result.success) {
        toast({ title: "Document uploaded", variant: "success" });
        router.refresh();
      } else {
        toast({ title: "Could not record upload", description: result.error, variant: "danger" });
      }

      event.target.value = "";
    });
  }

  return (
    <>
      <input
        id={inputId}
        type="file"
        onChange={handleFileChange}
        disabled={isPending}
        className="hidden"
      />
      <label
        htmlFor={inputId}
        className={cn(buttonVariants({ variant: "outline", size: "sm" }), "cursor-pointer", isPending && "pointer-events-none opacity-50")}
      >
        {isPending ? "Uploading..." : "Upload"}
      </label>
    </>
  );
}
