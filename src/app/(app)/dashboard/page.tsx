import { getDashboardData } from "@/features/dashboard/queries";
import { getMyDueActivities } from "@/features/activities/queries";
import { PipelineSummaryCard } from "@/components/dashboard/pipeline-summary-card";
import { LeadSummaryCard } from "@/components/dashboard/lead-summary-card";
import { QuotationsAwaitingActionCard, RecentContractsCard } from "@/components/dashboard/pipeline-feeds";
import { MyTasksCard } from "@/components/dashboard/my-tasks-card";

/**
 * Business Dashboard — CRM Core phase, Milestone 1. Replaces the Phase 1
 * proof-of-chain page. Read-only: no new tables, no new permissions, no
 * new Postgres functions — every card here aggregates data already
 * visible through existing RLS-scoped reads
 * (features/dashboard/queries.ts's own header comment has the full
 * reasoning). Overdue-task and Timeline-derived widgets are intentionally
 * NOT here yet — those depend on Activities (Milestone 4) and the
 * Timeline projection (a later phase), per CRM_IMPLEMENTATION_PLAN.md.
 */
export default async function DashboardPage() {
  const [data, dueActivities] = await Promise.all([getDashboardData(), getMyDueActivities()]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-h1">Dashboard</h1>
        <p className="mt-1 text-body text-neutral-700">Your pipeline, at a glance.</p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <PipelineSummaryCard summary={data.pipelineSummary} />
        <LeadSummaryCard summary={data.leadSummary} openTotal={data.openLeadsTotal} />
        <MyTasksCard activities={dueActivities} />
        <QuotationsAwaitingActionCard quotations={data.quotationsAwaitingAction} />
        <RecentContractsCard contracts={data.recentContracts} />
      </div>
    </div>
  );
}
