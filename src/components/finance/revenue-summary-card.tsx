import type { RevenueSummary } from "@/features/finance/queries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(amount);
}

/** Revenue dashboard summary — CRM Core phase, Milestone 10. */
export function RevenueSummaryCard({ summary }: { summary: RevenueSummary }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Revenue</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <p className="text-caption text-neutral-500">Total Invoiced</p>
            <p className="text-h2 font-semibold">{formatCurrency(summary.totalInvoiced)}</p>
          </div>
          <div>
            <p className="text-caption text-neutral-500">Collected</p>
            <p className="text-h2 font-semibold text-success">{formatCurrency(summary.totalCollected)}</p>
          </div>
          <div>
            <p className="text-caption text-neutral-500">Outstanding</p>
            <p className="text-h2 font-semibold">{formatCurrency(summary.totalOutstanding)}</p>
          </div>
          <div>
            <p className="text-caption text-neutral-500">Overdue ({summary.overdueCount})</p>
            <p className="text-h2 font-semibold text-danger">{formatCurrency(summary.overdueAmount)}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
