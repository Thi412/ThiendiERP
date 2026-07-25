"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Contract } from "@/features/crm/contracts/types";
import { CONTRACT_STATUS_LABEL, CONTRACT_STATUS_BADGE_VARIANT } from "@/features/crm/contracts/types";
import {
  activateContract,
  approveContract,
  cancelContract,
  completeContract,
  sendContract,
  signContract,
  submitContractForApproval,
} from "@/features/crm/contracts/actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";

function formatCurrency(amount: number, currency: string) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency }).format(amount);
}

/**
 * Contract card — SRS-015 (amended). The canonical lifecycle: draft ->
 * pending_approval -> approved -> sent -> signed -> active -> completed
 * (activate/complete added in Milestone 7, Contract Lifecycle), or
 * cancelled from any non-terminal status with a reason. Finance/
 * Education/Immigration subscribing to ContractSigned is independent of
 * this later lifecycle — activating/completing a Contract here has no
 * effect on those subscribers, which already fired at the Signed step.
 */
export function ContractCard({ contract, opportunityId }: { contract: Contract; opportunityId: string }) {
  const [isPending, startTransition] = useTransition();
  const [signing, setSigning] = useState(false);
  const [signedByName, setSignedByName] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const { toast } = useToast();
  const router = useRouter();

  function runAction(
    action: () => Promise<{ success: boolean; error?: string }>,
    successMessage: string,
  ) {
    startTransition(async () => {
      const result = await action();
      if (result.success) {
        toast({ title: successMessage, variant: "success" });
        setSigning(false);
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
          Contract{contract.contractNumber && <span className="ml-2 font-mono text-small">{contract.contractNumber}</span>}
        </CardTitle>
        <Badge variant={CONTRACT_STATUS_BADGE_VARIANT[contract.status]}>
          {CONTRACT_STATUS_LABEL[contract.status]}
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
            {contract.items.map((item) => (
              <TableRow key={item.id}>
                <TableCell>
                  {item.productName}{" "}
                  <span className="text-caption capitalize text-neutral-500">({item.productType})</span>
                </TableCell>
                <TableCell>{item.quantity}</TableCell>
                <TableCell>{formatCurrency(item.unitPrice, contract.currency)}</TableCell>
                <TableCell>{formatCurrency(item.lineTotal, contract.currency)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <p className="text-right text-small font-semibold">
          Total: {formatCurrency(contract.totalValue, contract.currency)}
        </p>

        {contract.status === "signed" && contract.signedByName && (
          <p className="text-small text-success">
            Signed by {contract.signedByName} on {new Date(contract.signedAt!).toLocaleDateString()}. Finance/
            Education/Immigration will pick this up once those modules subscribe to <code>ContractSigned</code>.
          </p>
        )}

        {contract.status === "signed" && (
          <Button
            size="sm"
            disabled={isPending}
            onClick={() => runAction(() => activateContract(contract.id, opportunityId), "Contract activated")}
            className="self-start"
          >
            Activate
          </Button>
        )}

        {contract.status === "active" && (
          <Button
            size="sm"
            disabled={isPending}
            onClick={() => runAction(() => completeContract(contract.id, opportunityId), "Contract completed")}
            className="self-start"
          >
            Mark Completed
          </Button>
        )}

        {!["completed", "cancelled", "terminated"].includes(contract.status) && !cancelling && (
          <Button size="sm" variant="outline" disabled={isPending} onClick={() => setCancelling(true)} className="self-start">
            Cancel Contract
          </Button>
        )}

        {cancelling && (
          <div className="flex flex-col gap-2">
            <textarea
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Reason for cancellation..."
              rows={2}
              className="rounded-md border border-border bg-background px-3 py-2 text-body outline-none focus:ring-2 focus:ring-primary"
            />
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="danger"
                disabled={isPending || !cancelReason.trim()}
                onClick={() =>
                  runAction(() => cancelContract(contract.id, opportunityId, cancelReason), "Contract cancelled")
                }
              >
                Confirm Cancellation
              </Button>
              <Button size="sm" variant="ghost" disabled={isPending} onClick={() => setCancelling(false)}>
                Back
              </Button>
            </div>
          </div>
        )}

        {contract.status === "draft" && (
          <Button
            size="sm"
            disabled={isPending}
            onClick={() =>
              runAction(() => submitContractForApproval(contract.id, opportunityId), "Submitted for approval")
            }
            className="self-start"
          >
            Submit for approval
          </Button>
        )}

        {contract.status === "pending_approval" && (
          <Button
            size="sm"
            disabled={isPending}
            onClick={() => runAction(() => approveContract(contract.id, opportunityId), "Contract approved")}
            className="self-start"
          >
            Approve
          </Button>
        )}

        {contract.status === "approved" && (
          <Button
            size="sm"
            disabled={isPending}
            onClick={() => runAction(() => sendContract(contract.id, opportunityId), "Contract sent")}
            className="self-start"
          >
            Send to customer
          </Button>
        )}

        {(contract.status === "sent" || contract.status === "viewed") && !signing && (
          <Button size="sm" disabled={isPending} onClick={() => setSigning(true)} className="self-start">
            Mark Signed
          </Button>
        )}

        {signing && (
          <div className="flex flex-col gap-2">
            <label className="text-small font-medium">Customer&apos;s signed name</label>
            <Input value={signedByName} onChange={(e) => setSignedByName(e.target.value)} />
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={isPending || signedByName.trim().length < 2}
                onClick={() =>
                  runAction(() => signContract(contract.id, opportunityId, signedByName), "Contract signed")
                }
              >
                Confirm Signature
              </Button>
              <Button size="sm" variant="ghost" disabled={isPending} onClick={() => setSigning(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
