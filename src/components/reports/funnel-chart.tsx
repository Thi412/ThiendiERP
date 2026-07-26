import type { FunnelStage } from "@/features/reports/queries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/** Simple CSS-bar funnel visualization — no chart library dependency added for this. */
export function FunnelChart({ stages }: { stages: FunnelStage[] }) {
  const maxCount = Math.max(...stages.map((s) => s.count), 1);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Funnel</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {stages.map((stage, i) => {
          const widthPct = (stage.count / maxCount) * 100;
          const prevCount = i > 0 ? stages[i - 1]!.count : stage.count;
          const dropOffPct = prevCount > 0 ? Math.round((stage.count / prevCount) * 100) : 100;

          return (
            <div key={stage.stage} className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-small">
                <span className="font-medium">{stage.stage}</span>
                <span className="text-neutral-500">
                  {stage.count}
                  {i > 0 && <span className="ml-2 text-caption">({dropOffPct}% of previous)</span>}
                </span>
              </div>
              <div className="h-6 w-full rounded bg-neutral-100">
                <div
                  className="h-6 rounded bg-primary transition-all"
                  style={{ width: `${Math.max(widthPct, 2)}%` }}
                />
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
