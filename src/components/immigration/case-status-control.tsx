"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ImmigrationCase, CaseStatus } from "@/features/immigration/types";
import { CASE_STATUS_LABEL } from "@/features/immigration/types";
import { updateCaseStatus } from "@/features/immigration/actions";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

const ALL_STATUSES: CaseStatus[] = [
  "case_opened", "document_collection", "application_submitted", "medical", "biometric",
  "embassy_review", "visa_approved", "visa_rejected", "departure_arranged", "completed",
  "on_hold", "cancelled", "withdrawn",
];

const REASON_REQUIRED: CaseStatus[] = ["on_hold", "cancelled", "withdrawn", "visa_rejected"];
const TERMINAL: CaseStatus[] = ["completed", "cancelled", "withdrawn"];

/**
 * Case status control — CRM Core phase, Milestone 9. Deliberately a
 * free "move to any status" select, not a fixed linear sequence like
 * Student's own control — immigration.update_case_status() (migration
 * 071) itself allows any non-terminal-to-non-terminal move, since the
 * real legal visa-processing sequence is business-process knowledge this
 * codebase does not have and should not guess at.
 */
export function CaseStatusControl({ immigrationCase }: { immigrationCase: ImmigrationCase }) {
  const [target, setTarget] = useState<CaseStatus | "">("");
  const [reason, setReason] = useState("");
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  if (TERMINAL.includes(immigrationCase.status)) return null;

  const needsReason = target !== "" && REASON_REQUIRED.includes(target);

  function submit() {
    if (!target) return;
    startTransition(async () => {
      const result = await updateCaseStatus(immigrationCase.id, target, reason || undefined);
      if (result.success) {
        toast({ title: "Status updated", variant: "success" });
        setTarget("");
        setReason("");
        router.refresh();
      } else {
        toast({ title: "Could not update status", description: result.error, variant: "danger" });
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-small font-medium">Update status</span>
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={target}
          onChange={(e) => setTarget(e.target.value as CaseStatus)}
          className="h-9 rounded-md border border-border bg-background px-3 text-small outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="">Select new status...</option>
          {ALL_STATUSES.filter((s) => s !== immigrationCase.status && !TERMINAL.includes(s)).map((s) => (
            <option key={s} value={s}>
              {CASE_STATUS_LABEL[s]}
            </option>
          ))}
          <option value="completed">{CASE_STATUS_LABEL.completed}</option>
        </select>
        <Button size="sm" disabled={isPending || !target || (needsReason && !reason.trim())} onClick={submit}>
          Update
        </Button>
      </div>
      {needsReason && (
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={`Reason for moving to ${CASE_STATUS_LABEL[target as CaseStatus]}...`}
          rows={2}
          className="rounded-md border border-border bg-background px-3 py-2 text-small outline-none focus:ring-2 focus:ring-primary"
        />
      )}
    </div>
  );
}
