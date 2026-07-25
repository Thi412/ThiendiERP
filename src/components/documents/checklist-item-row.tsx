"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ChecklistInstanceItem } from "@/features/documents/types";
import { ITEM_STATUS_LABEL, ITEM_STATUS_BADGE_VARIANT } from "@/features/documents/types";
import { rejectChecklistItem, requestAIVerification, verifyChecklistItem } from "@/features/documents/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { UploadChecklistItem } from "./upload-checklist-item";
import { useToast } from "@/components/ui/toast";

function formatFileSize(bytes: number | null): string {
  if (bytes === null) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * One row per checklist item — SRS-026's "Progress tracking". The current
 * (highest-version) uploaded file, if any, is item.files[0] (queries.ts
 * orders by version descending); older versions are listed underneath as
 * history, never deleted (documents.uploaded_files' own "never overwrite"
 * design, migration 042).
 */
export function ChecklistItemRow({
  item,
  revalidatePathTarget,
}: {
  item: ChecklistInstanceItem;
  revalidatePathTarget: string;
}) {
  const [isPending, startTransition] = useTransition();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const { toast } = useToast();
  const router = useRouter();

  const currentFile = item.files[0] ?? null;
  const olderFiles = item.files.slice(1);

  function runAction(action: () => Promise<{ success: boolean; error?: string }>, message: string) {
    startTransition(async () => {
      const result = await action();
      if (result.success) {
        toast({ title: message, variant: "success" });
        setRejecting(false);
        router.refresh();
      } else {
        toast({ title: "Action failed", description: result.error, variant: "danger" });
      }
    });
  }

  return (
    <div className="flex flex-col gap-2 border-b border-border py-3 last:border-b-0">
      <div className="flex items-center justify-between">
        <div>
          <span className="font-medium">{item.label}</span>
          {item.isRequired && <span className="ml-1 text-danger">*</span>}
          {item.dueDate && (
            <span className="ml-2 text-caption text-neutral-500">
              due {new Date(item.dueDate).toLocaleDateString()}
            </span>
          )}
        </div>
        <Badge variant={ITEM_STATUS_BADGE_VARIANT[item.status]}>{ITEM_STATUS_LABEL[item.status]}</Badge>
      </div>

      {item.rejectedReason && <p className="text-small text-danger">Rejected: {item.rejectedReason}</p>}

      {currentFile && (
        <div className="flex items-center justify-between rounded-md bg-neutral-50 px-3 py-2 text-small">
          <span>
            {currentFile.originalFilename} ({formatFileSize(currentFile.sizeBytes)}) — v{currentFile.version}
          </span>
          <Badge
            variant={
              currentFile.aiVerificationStatus === "flagged"
                ? "warning"
                : currentFile.aiVerificationStatus === "looks_correct"
                  ? "info"
                  : "neutral"
            }
          >
            AI: {currentFile.aiVerificationStatus}
          </Badge>
        </div>
      )}

      {currentFile?.aiVerificationNotes && (
        <p className="text-caption text-neutral-500">AI note: {currentFile.aiVerificationNotes}</p>
      )}

      {olderFiles.length > 0 && (
        <details className="text-caption text-neutral-500">
          <summary className="cursor-pointer">{olderFiles.length} earlier version(s)</summary>
          <ul className="ml-4 list-disc">
            {olderFiles.map((f) => (
              <li key={f.id}>
                v{f.version} — {f.originalFilename}
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="flex flex-wrap gap-2">
        <UploadChecklistItem checklistInstanceItemId={item.id} revalidatePathTarget={revalidatePathTarget} />

        {currentFile && item.status === "uploaded" && (
          <Button
            size="sm"
            variant="outline"
            disabled={isPending}
            onClick={() =>
              runAction(
                () =>
                  requestAIVerification(
                    currentFile.id,
                    currentFile.originalFilename ?? "",
                    item.documentType ?? item.label,
                    revalidatePathTarget,
                  ),
                "AI check complete",
              )
            }
          >
            AI check
          </Button>
        )}

        {item.status === "uploaded" && !rejecting && (
          <>
            <Button
              size="sm"
              disabled={isPending}
              onClick={() => runAction(() => verifyChecklistItem(item.id, revalidatePathTarget), "Verified")}
            >
              Verify
            </Button>
            <Button size="sm" variant="outline" disabled={isPending} onClick={() => setRejecting(true)}>
              Reject
            </Button>
          </>
        )}

        {rejecting && (
          <div className="flex w-full flex-col gap-2">
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason for rejection..."
              rows={2}
              className="rounded-md border border-border bg-background px-2 py-1 text-small outline-none focus:ring-2 focus:ring-primary"
            />
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="danger"
                disabled={isPending}
                onClick={() => runAction(() => rejectChecklistItem(item.id, reason, revalidatePathTarget), "Rejected")}
              >
                Confirm Rejection
              </Button>
              <Button size="sm" variant="ghost" disabled={isPending} onClick={() => setRejecting(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
