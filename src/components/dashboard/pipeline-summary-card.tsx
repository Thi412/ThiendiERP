import Link from "next/link";
import type { PipelineSummary } from "@/features/dashboard/queries";
import { OPEN_OPPORTUNITY_STATUSES, OPPORTUNITY_STATUS_LABEL } from "@/features/crm/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

/** Reuses the exact same six Opportunity stages the Pipeline Board (/crm/pipeline) already groups by — same source of truth, same order. */
export function PipelineSummaryCard({ summary }: { summary: PipelineSummary[] }) {
  const countByStatus = new Map(summary.map((s) => [s.status, s.count]));
  const allStatuses = [...OPEN_OPPORTUNITY_STATUSES, "won", "lost"] as const;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Pipeline</CardTitle>
        <Link href="/crm/pipeline" className="text-small text-primary hover:underline">
          Open board →
        </Link>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {allStatuses.map((status) => (
            <div key={status} className="flex flex-col items-center gap-1 rounded-md bg-neutral-50 p-3">
              <span className="text-h2 font-semibold">{countByStatus.get(status) ?? 0}</span>
              <Badge variant="neutral">{OPPORTUNITY_STATUS_LABEL[status]}</Badge>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
