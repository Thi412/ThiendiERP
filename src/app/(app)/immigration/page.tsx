import Link from "next/link";
import { getCasesList } from "@/features/immigration/queries";
import type { ImmigrationCase } from "@/features/immigration/types";
import { hasPermission } from "@/lib/auth/permissions";
import { EmptyState } from "@/components/ui/empty-state";
import { CaseListFilterBar } from "@/components/immigration/case-list-filter-bar";
import { CaseListTable } from "@/components/immigration/case-list-table";
import { Pagination } from "@/components/crm/pagination";

const PAGE_SIZE = 20;

/**
 * Case List — CRM Core phase, Milestone 9. Replaces the Phase 1
 * ComingSoon placeholder. Mirrors the Student List exactly. Cases are
 * still only ever CREATED by the Immigration ContractSigned subscriber —
 * this milestone adds the first real Case mutation (updateCaseStatus, on
 * the Detail page), not Case creation.
 *
 * Explicit `immigration.case.view` gate added (RBAC navigation audit).
 */
export default async function ImmigrationPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; sortBy?: string; sortDir?: string; page?: string }>;
}) {
  const canView = await hasPermission("immigration.case.view");
  if (!canView) {
    return (
      <EmptyState
        title="No access"
        description="You do not have immigration.case.view. Ask a Branch Manager, HR, CEO, or Super Admin for access."
      />
    );
  }

  const params = await searchParams;
  const page = Number(params.page ?? "1") || 1;

  const { cases, totalCount } = await getCasesList({
    search: params.q,
    status: params.status as ImmigrationCase["status"] | undefined,
    sortBy: (params.sortBy as "created_at" | "applicant_name" | "status" | undefined) ?? "created_at",
    sortDir: (params.sortDir as "asc" | "desc" | undefined) ?? "desc",
    page,
    pageSize: PAGE_SIZE,
  });

  const hasActiveFilters = Boolean(params.q || params.status);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-h1">Immigration Cases</h1>
        <p className="mt-1 text-body text-neutral-700">
          Created automatically when a Contract with an immigration line item is signed. Open a Case below to
          manage status, Activities, Documents, and Timeline.
        </p>
      </div>

      <CaseListFilterBar />

      {cases.length === 0 ? (
        <EmptyState
          title={hasActiveFilters ? "No Cases match these filters" : "No Cases yet"}
          description={
            hasActiveFilters
              ? "Try a different search term or clear the filters."
              : "Cases are created automatically when an immigration Contract is signed."
          }
          action={
            <Link href="/crm/opportunities" className="text-primary hover:underline">
              View Opportunities
            </Link>
          }
        />
      ) : (
        <>
          <CaseListTable cases={cases} />
          <Pagination page={page} pageSize={PAGE_SIZE} totalCount={totalCount} />
        </>
      )}
    </div>
  );
}
