import { getFunnelMetrics, getConsultantPerformance, getStudentConversionMetrics } from "@/features/reports/queries";
import { getRevenueSummary } from "@/features/finance/queries";
import { getAssignableUsers } from "@/features/crm/queries";
import { RevenueSummaryCard } from "@/components/finance/revenue-summary-card";
import { FunnelChart } from "@/components/reports/funnel-chart";
import { ConsultantPerformanceTable, StudentConversionCard } from "@/components/reports/report-cards";

/**
 * Reporting & BI — Milestone 14. Replaces the Phase 8 ComingSoon
 * placeholder. Entirely read-only, no new schema (see
 * features/reports/queries.ts's own header comment) — reuses
 * RevenueSummaryCard from Finance (Milestone 10) unchanged.
 */
export default async function ReportsPage() {
  const [funnel, performance, conversion, revenue, assignableUsers] = await Promise.all([
    getFunnelMetrics(),
    getConsultantPerformance(),
    getStudentConversionMetrics(),
    getRevenueSummary(),
    getAssignableUsers(),
  ]);

  const userNames = Object.fromEntries(assignableUsers.map((u) => [u.id, u.fullName ?? u.email]));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-h1">Reports & BI</h1>
        <p className="mt-1 text-body text-neutral-700">
          KPI Dashboard, Funnel, Revenue, Student Conversion, and Consultant Performance — all scoped by your
          own RLS visibility, exactly like every other screen in this app.
        </p>
      </div>

      <RevenueSummaryCard summary={revenue} />
      <FunnelChart stages={funnel} />
      <StudentConversionCard metrics={conversion} />
      <ConsultantPerformanceTable performance={performance} userNames={userNames} />
    </div>
  );
}
