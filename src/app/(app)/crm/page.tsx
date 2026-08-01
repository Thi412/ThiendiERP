import Link from "next/link";
import { getLeads } from "@/features/crm/queries";
import type { Lead } from "@/features/crm/types";
import { hasPermission } from "@/lib/auth/permissions";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LeadListFilterBar } from "@/components/crm/lead-list-filter-bar";
import { LeadListTable } from "@/components/crm/lead-list-table";
import { Pagination } from "@/components/crm/pagination";

const PAGE_SIZE = 20;

/**
 * Lead List — SRS-008 (amended), completed this round (CRM Core phase,
 * Milestone 2): search, filters, sorting, pagination, and bulk selection
 * (UI only — no bulk actions wired yet, per this milestone's own scope).
 * Only the current user's own Leads are ever returned here — RLS
 * (migration 013), not this page or its filters, enforces that; a filter
 * only narrows within what the caller can already see, never expands it.
 *
 * Explicit `crm.lead.view` gate added (RBAC navigation audit) — without
 * this, a user lacking the permission still loaded this page and simply
 * saw an empty list (RLS silently returning zero rows), which reads as
 * "no Leads exist yet" rather than "you don't have access" — confusing,
 * even though no data ever actually leaked.
 */
export default async function CrmPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    source?: string;
    sortBy?: string;
    sortDir?: string;
    page?: string;
  }>;
}) {
  const canView = await hasPermission("crm.lead.view");
  if (!canView) {
    return (
      <EmptyState
        title="No access"
        description="You do not have crm.lead.view. Ask a Branch Manager, HR, CEO, or Super Admin for access."
      />
    );
  }

  const params = await searchParams;
  const page = Number(params.page ?? "1") || 1;

  const { leads, totalCount } = await getLeads({
    search: params.q,
    status: params.status as Lead["status"] | undefined,
    source: params.source as Lead["source"] | undefined,
    sortBy: (params.sortBy as "created_at" | "full_name" | "status" | undefined) ?? "created_at",
    sortDir: (params.sortDir as "asc" | "desc" | undefined) ?? "desc",
    page,
    pageSize: PAGE_SIZE,
  });

  const hasActiveFilters = Boolean(params.q || params.status || params.source);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-h1">Leads</h1>
          <p className="mt-1 text-body text-neutral-700">
            Top-of-funnel qualification only. Reaching &ldquo;Qualified&rdquo;
            automatically creates an Opportunity.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/crm/pipeline" className={buttonVariants({ variant: "outline" })}>
            Pipeline
          </Link>
          <Link href="/crm/new" className={buttonVariants({ variant: "primary" })}>
            New Lead
          </Link>
        </div>
      </div>

      <LeadListFilterBar />

      {leads.length === 0 ? (
        <EmptyState
          title={hasActiveFilters ? "No Leads match these filters" : "No Leads yet"}
          description={
            hasActiveFilters
              ? "Try a different search term or clear the filters."
              : "Create your first Lead to start the sales pipeline."
          }
          action={
            <Link href="/crm/new" className={buttonVariants({ variant: "primary" })}>
              New Lead
            </Link>
          }
        />
      ) : (
        <>
          <LeadListTable leads={leads} />
          <Pagination page={page} pageSize={PAGE_SIZE} totalCount={totalCount} />
        </>
      )}
    </div>
  );
}
