import Link from "next/link";
import { getOpportunitiesList } from "@/features/crm/queries";
import type { Opportunity } from "@/features/crm/types";
import { hasPermission } from "@/lib/auth/permissions";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { OpportunityListFilterBar } from "@/components/crm/opportunity-list-filter-bar";
import { OpportunityListTable } from "@/components/crm/opportunity-list-table";
import { OpportunityKanbanReadOnly } from "@/components/crm/opportunity-kanban-readonly";
import { ViewToggle } from "@/components/crm/view-toggle";
import { Pagination } from "@/components/crm/pagination";

const PAGE_SIZE = 20;

/**
 * Opportunity List — CRM Core phase, Milestone 3. Search/filters/sort/
 * pagination mirror the Lead List (Milestone 2) exactly; a Table view
 * (default) and a read-only Kanban view (grouped by stage, no
 * stage-move affordance — that stays exclusively on the interactive
 * `/crm/pipeline` board). Reuses `Pagination` (Milestone 2) unchanged.
 *
 * Explicit `crm.opportunity.view` gate added (RBAC navigation audit).
 */
export default async function OpportunityListPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    sortBy?: string;
    sortDir?: string;
    page?: string;
    view?: string;
  }>;
}) {
  const canView = await hasPermission("crm.opportunity.view");
  if (!canView) {
    return (
      <EmptyState
        title="No access"
        description="You do not have crm.opportunity.view. Ask a Branch Manager, HR, CEO, or Super Admin for access."
      />
    );
  }

  const params = await searchParams;
  const page = Number(params.page ?? "1") || 1;
  const view = params.view === "kanban" ? "kanban" : "table";

  const { opportunities, totalCount } = await getOpportunitiesList({
    search: params.q,
    status: params.status as Opportunity["status"] | undefined,
    sortBy: (params.sortBy as "created_at" | "name" | "status" | "estimated_value" | undefined) ?? "created_at",
    sortDir: (params.sortDir as "asc" | "desc" | undefined) ?? "desc",
    page,
    pageSize: PAGE_SIZE,
  });

  const hasActiveFilters = Boolean(params.q || params.status);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-h1">Opportunities</h1>
          <p className="mt-1 text-body text-neutral-700">
            Every Opportunity visible to you. Use the interactive{" "}
            <Link href="/crm/pipeline" className="text-primary hover:underline">
              Pipeline Board
            </Link>{" "}
            to move a stage.
          </p>
        </div>
        <ViewToggle />
      </div>

      <OpportunityListFilterBar />

      {opportunities.length === 0 ? (
        <EmptyState
          title={hasActiveFilters ? "No Opportunities match these filters" : "No Opportunities yet"}
          description={
            hasActiveFilters
              ? "Try a different search term or clear the filters."
              : "Opportunities are created automatically when a Lead is Qualified."
          }
          action={
            <Link href="/crm" className={buttonVariants({ variant: "primary" })}>
              View Leads
            </Link>
          }
        />
      ) : view === "kanban" ? (
        <OpportunityKanbanReadOnly opportunities={opportunities} />
      ) : (
        <>
          <OpportunityListTable opportunities={opportunities} />
          <Pagination page={page} pageSize={PAGE_SIZE} totalCount={totalCount} />
        </>
      )}
    </div>
  );
}
