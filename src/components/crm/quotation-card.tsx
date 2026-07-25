"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Quotation } from "@/features/crm/quotations/types";
import { QUOTATION_STATUS_LABEL, QUOTATION_STATUS_BADGE_VARIANT } from "@/features/crm/quotations/types";
import { acceptQuotation, rejectQuotation, sendQuotation, submitQuotationForApproval, approveQuotation } from "@/features/crm/quotations/actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";

function formatCurrency(amount: number, currency: string) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency }).format(amount);
}

export function QuotationCard({ quotation, opportunityId }: { quotation: Quotation; opportunityId: string }) {
  const [isPending, startTransition] = useTransition();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const { toast } = useToast();
  const router = useRouter();

  function runAction(action: () => Promise<{ success: boolean; error?: string }>, successMessage: string) {
    startTransition(async () => {
      const result = await action();
      if (result.success) {
        toast({ title: successMessage, variant: "success" });
        setRejecting(false);
        setReason("");
        router.refresh();
      } else {
        toast({ title: "Action failed", description: result.error, variant: "danger" });
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Quotation v{quotation.version}
          {quotation.validUntil && (
            <span className="ml-2 text-small font-normal text-neutral-500">
              (valid until {new Date(quotation.validUntil).toLocaleDateString()})
            </span>
          )}
        </CardTitle>
        <Badge variant={QUOTATION_STATUS_BADGE_VARIANT[quotation.status]}>
          {QUOTATION_STATUS_LABEL[quotation.status]}
        </Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Item</TableHead>
              <TableHead>Qty</TableHead>
              <TableHead>Unit Price</TableHead>
              <TableHead>Line Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {quotation.items.map((item) => (
              <TableRow key={item.id}>
                <TableCell>
                  {item.productName}{" "}
                  <span className="text-caption capitalize text-neutral-500">({item.productType})</span>
                </TableCell>
                <TableCell>{item.quantity}</TableCell>
                <TableCell>{formatCurrency(item.unitPrice, quotation.currency)}</TableCell>
                <TableCell>{formatCurrency(item.lineTotal, quotation.currency)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <dl className="grid grid-cols-[auto_1fr] justify-end gap-x-4 text-small">
          <dt className="text-right text-neutral-500">Subtotal</dt>
          <dd className="text-right">{formatCurrency(quotation.subtotal, quotation.currency)}</dd>
          <dt className="text-right text-neutral-500">Discount ({quotation.discountPercent}%)</dt>
          <dd className="text-right">-{formatCurrency(quotation.discountAmount, quotation.currency)}</dd>
          <dt className="text-right font-semibold">Total</dt>
          <dd className="text-right font-semibold">{formatCurrency(quotation.totalAmount, quotation.currency)}</dd>
        </dl>

        {quotation.rejectedReason && (
          <p className="text-small text-danger">Rejected: {quotation.rejectedReason}</p>
        )}

        {quotation.status === "draft" && (
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={isPending}
              onClick={() =>
                runAction(
                  () => submitQuotationForApproval(quotation.id, opportunityId),
                  "Submitted for approval",
                )
              }
            >
              Submit for approval
            </Button>
            <Button
              size="sm"
              disabled={isPending}
              onClick={() => runAction(() => sendQuotation(quotation.id, opportunityId), "Quotation sent")}
            >
              Send to customer
            </Button>
          </div>
        )}

        {quotation.status === "pending_approval" && (
          <Button
            size="sm"
            disabled={isPending}
            onClick={() => runAction(() => approveQuotation(quotation.id, opportunityId), "Quotation approved")}
            className="self-start"
          >
            Approve
          </Button>
        )}

        {quotation.status === "approved" && (
          <Button
            size="sm"
            disabled={isPending}
            onClick={() => runAction(() => sendQuotation(quotation.id, opportunityId), "Quotation sent")}
            className="self-start"
          >
            Send to customer
          </Button>
        )}

        {(quotation.status === "sent" || quotation.status === "viewed") && !rejecting && (
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={isPending}
              onClick={() => runAction(() => acceptQuotation(quotation.id, opportunityId), "Quotation accepted")}
            >
              Mark Accepted
            </Button>
            <Button size="sm" variant="outline" disabled={isPending} onClick={() => setRejecting(true)}>
              Mark Rejected
            </Button>
          </div>
        )}

        {rejecting && (
          <div className="flex flex-col gap-2">
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason for rejection..."
              rows={2}
              className="rounded-md border border-border bg-background px-3 py-2 text-body outline-none focus:ring-2 focus:ring-primary"
            />
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="danger"
                disabled={isPending}
                onClick={() => runAction(() => rejectQuotation(quotation.id, opportunityId, reason), "Quotation rejected")}
              >
                Confirm Rejection
              </Button>
              <Button size="sm" variant="ghost" disabled={isPending} onClick={() => setRejecting(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
