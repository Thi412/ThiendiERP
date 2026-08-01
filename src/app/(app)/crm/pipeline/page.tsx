import Link from "next/link";
import { getOpportunities } from "@/features/crm/queries";
import type { OpportunityStatus } from "@/features/crm/types";
import { OPPORTUNITY_STATUS_LABEL } from "@/features/crm/types";
import { hasPermission } from "@/lib/auth/permissions";
import { OpportunityPipelineCard } from "@/components/crm/opportunity-pipeline-card";
import { EmptyState } from "@/components/ui/empty-state";

const COLUMNS: OpportunityStatus[] = ["open", "proposal", "negotiation", "verbal_agreement", "won", "lost"];

/**
 * Opportunity Pipeline Board — SRS-011 (amended). Every Opportunity
 * visible to the caller (RLS decides which — the same company/branch/
 * ownership rules as everywhere else in CRM), grouped into columns by
 * stage. This is the "real workspace instead of a Card on the Lead page"
 * the README has been promising since the Contract round.
 *
 * Explicit `crm.opportunity.view` gate added (RBAC navigation audit) —
 * same permission as the Opportunity List, since this reads the exact
 * same underlying data, just grouped differently.
 */
export default async function PipelineBoardPage() {
  const canView = await hasPermission("crm.opportunity.view");
  if (!canView) {
    return (
      <EmptyState
        title="No access"
        description="You do not have crm.opportunity.view. Ask a Branch Manager, HR, CEO, or Super Admin for access."
      />
    );
  }

  const opportunities = await getOpportunities();

  if (opportunities.length === 0) {
    return (
      <EmptyState
        title="No Opportunities yet"
        description="Opportunities are created automatically when a Lead is qualified — see the Leads screen."
      />
    );
  }

  const byStatus = new Map<OpportunityStatus, typeof opportunities>();
  for (const status of COLUMNS) {
    byStatus.set(
      status,
      opportunities.filter((o) => o.status === status),
    );
  }

  return (
    <div className="flex h-full flex-col gap-4">
      <div>
        <h1 className="text-h1">Pipeline</h1>
        <p className="mt-1 text-body text-neutral-700">
          Every Opportunity you can see, grouped by stage. Move a card&apos;s stage via its dropdown, or
          mark it Won/Lost. See the{" "}
          <Link href="/crm/opportunities" className="text-primary hover:underline">
            searchable list
          </Link>{" "}
          for filters, sorting, and pagination.
        </p>
      </div>

      <div className="flex flex-1 gap-4 overflow-x-auto pb-4">
        {COLUMNS.map((status) => {
          const columnOpportunities = byStatus.get(status) ?? [];

          return (
            <div key={status} className="flex w-72 shrink-0 flex-col gap-3">
              <div className="flex items-center justify-between rounded-md bg-neutral-100 px-3 py-2">
                <span className="text-small font-semibold">{OPPORTUNITY_STATUS_LABEL[status]}</span>
                <span className="text-caption text-neutral-500">{columnOpportunities.length}</span>
              </div>

              <div className="flex flex-col gap-3">
                {columnOpportunities.map((opportunity) => (
                  <OpportunityPipelineCard key={opportunity.id} opportunity={opportunity} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
