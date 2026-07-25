import Link from "next/link";
import type { QuotationAwaitingAction, RecentContract } from "@/features/dashboard/queries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

function formatCurrency(amount: number, currency: string) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency }).format(amount);
}

export function QuotationsAwaitingActionCard({ quotations }: { quotations: QuotationAwaitingAction[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Quotations Awaiting Action</CardTitle>
      </CardHeader>
      <CardContent>
        {quotations.length === 0 ? (
          <EmptyState title="Nothing pending" description="No Quotations are currently waiting on a customer response." />
        ) : (
          <ul className="flex flex-col gap-2">
            {quotations.map((q) => (
              <li key={q.id}>
                <Link
                  href={`/crm/opportunities/${q.opportunityId}`}
                  className="flex items-center justify-between rounded-md px-2 py-1.5 text-small hover:bg-neutral-50"
                >
                  <span>
                    {q.opportunityName} <span className="text-neutral-500">(v{q.version})</span>
                  </span>
                  <span className="font-medium">{formatCurrency(q.totalAmount, q.currency)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function RecentContractsCard({ contracts }: { contracts: RecentContract[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recently Signed Contracts</CardTitle>
      </CardHeader>
      <CardContent>
        {contracts.length === 0 ? (
          <EmptyState title="No signed Contracts yet" description="Signed Contracts will appear here." />
        ) : (
          <ul className="flex flex-col gap-2">
            {contracts.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/crm/opportunities/${c.opportunityId}`}
                  className="flex items-center justify-between rounded-md px-2 py-1.5 text-small hover:bg-neutral-50"
                >
                  <span>
                    {c.opportunityName}{" "}
                    {c.contractNumber && <span className="font-mono text-neutral-500">({c.contractNumber})</span>}
                  </span>
                  <span className="font-medium">{formatCurrency(c.totalValue, c.currency)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
