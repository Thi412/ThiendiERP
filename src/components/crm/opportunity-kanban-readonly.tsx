import Link from "next/link";
import type { Opportunity, OpportunityStatus } from "@/features/crm/types";
import { OPPORTUNITY_STATUS_LABEL } from "@/features/crm/types";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const COLUMNS: OpportunityStatus[] = ["open", "proposal", "negotiation", "verbal_agreement", "won", "lost"];

function formatCurrency(amount: number | null, currency: string) {
  if (amount === null) return "—";
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency }).format(amount);
}

/**
 * Opportunity List — read-only Kanban view. CRM Core phase, Milestone 3.
 * Deliberately NOT the interactive `/crm/pipeline` board (which stays as
 * the single, real place a stage transition happens, via
 * `updateOpportunityStage()`/`OpportunityPipelineCard`) — this is purely
 * a visual grouping-by-stage of whatever page of results the List's own
 * filters/pagination already produced, with no stage-move affordance at
 * all. A card here only links to Opportunity Detail.
 */
export function OpportunityKanbanReadOnly({ opportunities }: { opportunities: Opportunity[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 overflow-x-auto sm:grid-cols-3 lg:grid-cols-6">
      {COLUMNS.map((status) => {
        const inColumn = opportunities.filter((o) => o.status === status);
        return (
          <div key={status} className="flex min-w-48 flex-col gap-2">
            <div className="flex items-center justify-between">
              <Badge variant="neutral">{OPPORTUNITY_STATUS_LABEL[status]}</Badge>
              <span className="text-caption text-neutral-500">{inColumn.length}</span>
            </div>
            <div className="flex flex-col gap-2">
              {inColumn.map((opp) => (
                <Link key={opp.id} href={`/crm/opportunities/${opp.id}`}>
                  <Card className="transition-shadow hover:shadow-md">
                    <CardContent className="flex flex-col gap-1 p-3">
                      <span className="text-small font-medium">{opp.name}</span>
                      <span className="text-caption text-neutral-500">
                        {formatCurrency(opp.estimatedValue, opp.currency)}
                      </span>
                    </CardContent>
                  </Card>
                </Link>
              ))}
              {inColumn.length === 0 && <p className="text-caption text-neutral-400">Empty</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
