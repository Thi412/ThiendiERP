import Link from "next/link";
import { getStudentsList } from "@/features/education/queries";
import type { Student } from "@/features/education/types";
import { hasPermission } from "@/lib/auth/permissions";
import { EmptyState } from "@/components/ui/empty-state";
import { StudentListFilterBar } from "@/components/education/student-list-filter-bar";
import { StudentListTable } from "@/components/education/student-list-table";
import { Pagination } from "@/components/crm/pagination";

const PAGE_SIZE = 20;

/**
 * Student List — CRM Core phase, Milestone 8. Replaces the Phase 1
 * ComingSoon placeholder. Search/filter/sort/pagination mirror Lead/
 * Opportunity exactly. Students are still only ever CREATED by the
 * Education ContractSigned subscriber (never by a Server Action here) —
 * this milestone adds the first real Student mutation
 * (updateStudentStatus, on the Detail page), not Student creation.
 *
 * Explicit `education.student.view` gate added (RBAC navigation audit).
 */
export default async function EducationPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; sortBy?: string; sortDir?: string; page?: string }>;
}) {
  const canView = await hasPermission("education.student.view");
  if (!canView) {
    return (
      <EmptyState
        title="No access"
        description="You do not have education.student.view. Ask a Branch Manager, HR, CEO, or Super Admin for access."
      />
    );
  }

  const params = await searchParams;
  const page = Number(params.page ?? "1") || 1;

  const { students, totalCount } = await getStudentsList({
    search: params.q,
    status: params.status as Student["status"] | undefined,
    sortBy: (params.sortBy as "created_at" | "full_name" | "status" | undefined) ?? "created_at",
    sortDir: (params.sortDir as "asc" | "desc" | undefined) ?? "desc",
    page,
    pageSize: PAGE_SIZE,
  });

  const hasActiveFilters = Boolean(params.q || params.status);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-h1">Students</h1>
        <p className="mt-1 text-body text-neutral-700">
          Created automatically when a Contract with an education line item is signed. See a Student&apos;s
          linked Opportunity for the originating deal, or open a Student below to manage status, Activities,
          Documents, and Timeline.
        </p>
      </div>

      <StudentListFilterBar />

      {students.length === 0 ? (
        <EmptyState
          title={hasActiveFilters ? "No Students match these filters" : "No Students yet"}
          description={
            hasActiveFilters
              ? "Try a different search term or clear the filters."
              : "Students are created automatically when an education Contract is signed."
          }
          action={
            <Link href="/crm/opportunities" className="text-primary hover:underline">
              View Opportunities
            </Link>
          }
        />
      ) : (
        <>
          <StudentListTable students={students} />
          <Pagination page={page} pageSize={PAGE_SIZE} totalCount={totalCount} />
        </>
      )}
    </div>
  );
}
