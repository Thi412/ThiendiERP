"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Student, StudentStatus } from "@/features/education/types";
import { updateStudentStatus } from "@/features/education/actions";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

const NEXT_STATUS: Partial<Record<StudentStatus, StudentStatus>> = {
  enrolled: "active",
  active: "completed",
};

export function StudentStatusControl({ student }: { student: Student }) {
  const [withdrawing, setWithdrawing] = useState(false);
  const [reason, setReason] = useState("");
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function run(status: StudentStatus, withdrawReason?: string) {
    startTransition(async () => {
      const result = await updateStudentStatus(student.id, status, withdrawReason);
      if (result.success) {
        toast({ title: "Status updated", variant: "success" });
        setWithdrawing(false);
        router.refresh();
      } else {
        toast({ title: "Could not update status", description: result.error, variant: "danger" });
      }
    });
  }

  const nextStatus = NEXT_STATUS[student.status];
  const isTerminal = student.status === "completed" || student.status === "withdrawn";

  if (isTerminal) return null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        {nextStatus && (
          <Button size="sm" disabled={isPending} onClick={() => run(nextStatus)}>
            Mark {nextStatus}
          </Button>
        )}
        {!withdrawing && (
          <Button size="sm" variant="outline" disabled={isPending} onClick={() => setWithdrawing(true)}>
            Withdraw
          </Button>
        )}
      </div>

      {withdrawing && (
        <div className="flex flex-col gap-2">
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for withdrawal..."
            rows={2}
            className="rounded-md border border-border bg-background px-3 py-2 text-small outline-none focus:ring-2 focus:ring-primary"
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="danger"
              disabled={isPending || !reason.trim()}
              onClick={() => run("withdrawn", reason)}
            >
              Confirm Withdrawal
            </Button>
            <Button size="sm" variant="ghost" disabled={isPending} onClick={() => setWithdrawing(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
