import Link from "next/link";
import type { LeadSummary } from "@/features/dashboard/queries";
import { LEAD_STATUS_LABEL } from "@/features/crm/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const OPEN_LEAD_STATUSES = ["new", "contacted", "consultation"] as const;

export function LeadSummaryCard({ summary, openTotal }: { summary: LeadSummary[]; openTotal: number }) {
  const countByStatus = new Map(summary.map((s) => [s.status, s.count]));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Open Leads</CardTitle>
        <Link href="/crm" className="text-small text-primary hover:underline">
          View all →
        </Link>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-h1 font-semibold">{openTotal}</p>
        <div className="flex flex-wrap gap-2">
          {OPEN_LEAD_STATUSES.map((status) => (
            <Badge key={status} variant="info">
              {LEAD_STATUS_LABEL[status]}: {countByStatus.get(status) ?? 0}
            </Badge>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
