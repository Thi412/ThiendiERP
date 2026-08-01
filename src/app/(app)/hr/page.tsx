import { getDepartments, getLeaveRequests, getPerformanceReviews } from "@/features/hr/queries";
import { getCurrentUserContext } from "@/lib/auth/current-user-context";
import { hasPermission } from "@/lib/auth/permissions";
import { DepartmentsSection } from "@/components/hr/departments-section";
import { LeaveSection } from "@/components/hr/leave-section";
import { PerformanceSection } from "@/components/hr/performance-section";

/**
 * HR Foundation — Milestone 13. Replaces the Phase 6 ComingSoon
 * placeholder. "Employee" and "Role" are not built here — core.users and
 * core.roles/permissions already cover both, since Phase 1. This page
 * covers what's genuinely new: Departments, Leave, Performance Reviews.
 *
 * Unlike other modules, this page is NOT gated behind a single .view
 * permission for the whole page — every employee has a legitimate
 * reason to be here (requesting their own Leave), which is exactly what
 * hr.leave_requests' own RLS policy already allows (self-scope, no
 * separate .view permission needed). Only the Departments section is
 * conditionally hidden without hr.department.view (RBAC navigation
 * audit) — it previously rendered for everyone regardless.
 */
export default async function HrPage() {
  const context = await getCurrentUserContext();

  const [departments, leaveRequests, performanceReviews, canViewDepartments, canCreateDepartment, canApproveLeave] =
    await Promise.all([
      getDepartments(),
      getLeaveRequests(),
      getPerformanceReviews(),
      hasPermission("hr.department.view"),
      hasPermission("hr.department.create"),
      hasPermission("hr.leave.approve"),
    ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-h1">HR</h1>
        <p className="mt-1 text-body text-neutral-700">
          Departments, Leave, and Performance Reviews. Employee records and Roles are managed under Settings.
        </p>
      </div>

      {canViewDepartments && <DepartmentsSection departments={departments} canCreate={canCreateDepartment} />}
      <LeaveSection leaveRequests={leaveRequests} currentUserId={context?.userId ?? ""} canApprove={canApproveLeave} />
      <PerformanceSection reviews={performanceReviews} currentUserId={context?.userId ?? ""} />
    </div>
  );
}
