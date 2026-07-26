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
 */
export default async function HrPage() {
  const context = await getCurrentUserContext();

  const [departments, leaveRequests, performanceReviews, canCreateDepartment, canApproveLeave] = await Promise.all([
    getDepartments(),
    getLeaveRequests(),
    getPerformanceReviews(),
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

      <DepartmentsSection departments={departments} canCreate={canCreateDepartment} />
      <LeaveSection leaveRequests={leaveRequests} currentUserId={context?.userId ?? ""} canApprove={canApproveLeave} />
      <PerformanceSection reviews={performanceReviews} currentUserId={context?.userId ?? ""} />
    </div>
  );
}
