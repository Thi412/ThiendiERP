"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Invoice, PaymentSchedule } from "@/features/finance/types";
import { recordPayment, cancelInvoice } from "@/features/finance/actions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

const METHODS = ["cash", "bank_transfer", "card", "e_wallet", "other"] as const;

export function RecordPaymentForm({ invoice }: { invoice: Invoice }) {
  const remaining = invoice.totalAmount - invoice.amountPaid;
  const [amount, setAmount] = useState(String(remaining));
  const [method, setMethod] = useState<(typeof METHODS)[number]>("bank_transfer");
  const [reference, setReference] = useState("");
  const [scheduleId, setScheduleId] = useState("");
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  const pendingSchedules: PaymentSchedule[] = invoice.schedules.filter((s) => s.status === "pending");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount <= 0) return;

    startTransition(async () => {
      const result = await recordPayment(
        invoice.id,
        numericAmount,
        method,
        reference || undefined,
        scheduleId || undefined,
      );
      if (result.success) {
        toast({ title: "Payment recorded", variant: "success" });
        setReference("");
        router.refresh();
      } else {
        toast({ title: "Could not record payment", description: result.error, variant: "danger" });
      }
    });
  }

  if (invoice.status === "paid" || invoice.status === "cancelled") return null;

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <span className="text-small font-medium">Record a payment</span>
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <label className="text-caption text-neutral-500">Amount</label>
          <Input
            type="number"
            min="0"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-40"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-caption text-neutral-500">Method</label>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as (typeof METHODS)[number])}
            className="h-9 rounded-md border border-border bg-background px-3 text-small outline-none focus:ring-2 focus:ring-primary"
          >
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {m.replace("_", " ")}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-caption text-neutral-500">Reference</label>
          <Input value={reference} onChange={(e) => setReference(e.target.value)} className="w-36" />
        </div>
        {pendingSchedules.length > 0 && (
          <div className="flex flex-col gap-1">
            <label className="text-caption text-neutral-500">Installment</label>
            <select
              value={scheduleId}
              onChange={(e) => setScheduleId(e.target.value)}
              className="h-9 rounded-md border border-border bg-background px-3 text-small outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="">None</option>
              {pendingSchedules.map((s) => (
                <option key={s.id} value={s.id}>
                  #{s.installmentNumber} ({new Date(s.dueDate).toLocaleDateString()})
                </option>
              ))}
            </select>
          </div>
        )}
        <Button type="submit" size="sm" disabled={isPending || !Number(amount)}>
          {isPending ? "Recording..." : "Record Payment"}
        </Button>
      </div>
    </form>
  );
}

export function CancelInvoiceControl({ invoiceId }: { invoiceId: string }) {
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function submit() {
    startTransition(async () => {
      const result = await cancelInvoice(invoiceId, reason);
      if (result.success) {
        toast({ title: "Invoice cancelled", variant: "success" });
        setCancelling(false);
        router.refresh();
      } else {
        toast({ title: "Could not cancel", description: result.error, variant: "danger" });
      }
    });
  }

  if (!cancelling) {
    return (
      <Button size="sm" variant="outline" onClick={() => setCancelling(true)} className="self-start">
        Cancel Invoice
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Reason for cancellation..."
        rows={2}
        className="rounded-md border border-border bg-background px-3 py-2 text-small outline-none focus:ring-2 focus:ring-primary"
      />
      <div className="flex gap-2">
        <Button size="sm" variant="danger" disabled={isPending || !reason.trim()} onClick={submit}>
          Confirm Cancellation
        </Button>
        <Button size="sm" variant="ghost" disabled={isPending} onClick={() => setCancelling(false)}>
          Back
        </Button>
      </div>
    </div>
  );
}
