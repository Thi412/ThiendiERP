"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { LeaveRequest, LeaveType } from "@/features/hr/types";
import { LEAVE_TYPE_LABEL, LEAVE_STATUS_BADGE_VARIANT } from "@/features/hr/types";
import { submitLeaveRequest, decideLeaveRequest, cancelLeaveRequest } from "@/features/hr/actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

const TYPES: LeaveType[] = ["annual", "sick", "unpaid", "other"];

function LeaveRow({
  leave,
  currentUserId,
  canApprove,
}: {
  leave: LeaveRequest;
  currentUserId: string;
  canApprove: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const { toast } = useToast();
  const router = useRouter();

  function decide(approve: boolean) {
    startTransition(async () => {
      const result = await decideLeaveRequest(leave.id, approve, reason || undefined);
      if (result.success) {
        toast({ title: approve ? "Leave approved" : "Leave rejected", variant: "success" });
        setRejecting(false);
        router.refresh();
      } else {
        toast({ title: "Could not decide", description: result.error, variant: "danger" });
      }
    });
  }

  function cancel() {
    startTransition(async () => {
      const result = await cancelLeaveRequest(leave.id);
      if (result.success) {
        toast({ title: "Leave cancelled", variant: "success" });
        router.refresh();
      } else {
        toast({ title: "Could not cancel", description: result.error, variant: "danger" });
      }
    });
  }

  return (
    <div className="flex flex-col gap-2 border-b border-border py-3 last:border-b-0">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-medium">
            {LEAVE_TYPE_LABEL[leave.leaveType]}: {new Date(leave.startDate).toLocaleDateString()} -{" "}
            {new Date(leave.endDate).toLocaleDateString()}
          </p>
          {leave.reason && <p className="text-caption text-neutral-500">{leave.reason}</p>}
        </div>
        <Badge variant={LEAVE_STATUS_BADGE_VARIANT[leave.status]}>{leave.status}</Badge>
      </div>
      {leave.status === "pending" && leave.userId === currentUserId && (
        <Button size="sm" variant="outline" disabled={isPending} onClick={cancel} className="self-start">
          Cancel
        </Button>
      )}
      {leave.status === "pending" && canApprove && leave.userId !== currentUserId && !rejecting && (
        <div className="flex gap-2">
          <Button size="sm" disabled={isPending} onClick={() => decide(true)}>
            Approve
          </Button>
          <Button size="sm" variant="outline" disabled={isPending} onClick={() => setRejecting(true)}>
            Reject
          </Button>
        </div>
      )}
      {rejecting && (
        <div className="flex flex-col gap-2">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason for rejection..." />
          <div className="flex gap-2">
            <Button size="sm" variant="danger" disabled={isPending || !reason.trim()} onClick={() => decide(false)}>
              Confirm Rejection
            </Button>
            <Button size="sm" variant="ghost" disabled={isPending} onClick={() => setRejecting(false)}>
              Back
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function LeaveSection({
  leaveRequests,
  currentUserId,
  canApprove,
}: {
  leaveRequests: LeaveRequest[];
  currentUserId: string;
  canApprove: boolean;
}) {
  const [creating, setCreating] = useState(false);
  const [leaveType, setLeaveType] = useState<LeaveType>("annual");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!startDate || !endDate) return;

    startTransition(async () => {
      const result = await submitLeaveRequest({ leaveType, startDate, endDate, reason: reason || undefined });
      if (result.success) {
        toast({ title: "Leave request submitted", variant: "success" });
        setStartDate("");
        setEndDate("");
        setReason("");
        setCreating(false);
        router.refresh();
      } else {
        toast({ title: "Could not submit", description: result.error, variant: "danger" });
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Leave Requests</CardTitle>
        {!creating && (
          <Button size="sm" onClick={() => setCreating(true)}>
            Request Leave
          </Button>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {creating && (
          <form onSubmit={submit} className="flex flex-wrap items-end gap-2 rounded-md border border-border p-4">
            <div className="flex flex-col gap-1">
              <label className="text-caption text-neutral-500">Type</label>
              <select
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                className="h-9 rounded-md border border-border bg-background px-3 text-small outline-none focus:ring-2 focus:ring-primary"
              >
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {LEAVE_TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-caption text-neutral-500">Start</label>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-40" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-caption text-neutral-500">End</label>
              <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-40" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-caption text-neutral-500">Reason</label>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} className="w-48" />
            </div>
            <Button type="submit" size="sm" disabled={isPending || !startDate || !endDate}>
              {isPending ? "Submitting..." : "Submit"}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setCreating(false)}>
              Cancel
            </Button>
          </form>
        )}

        {leaveRequests.length === 0 ? (
          <p className="text-small text-neutral-500">No Leave requests yet.</p>
        ) : (
          <div>
            {leaveRequests.map((l) => (
              <LeaveRow key={l.id} leave={l} currentUserId={currentUserId} canApprove={canApprove} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
