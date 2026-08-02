import Link from "next/link";
import {
  getHubDashboardSummary,
  getRecentlyUploaded,
  getPendingVerification,
  getExpiringDocuments,
  getMissingDocuments,
} from "@/features/documents-hub/queries";
import { buttonVariants } from "@/components/ui/button";
import { hasPermission } from "@/lib/auth/permissions";
import { EmptyState } from "@/components/ui/empty-state";
import {
  SummaryStrip,
  RecentlyUploadedWidget,
  PendingVerificationWidget,
  MissingDocumentsWidget,
  ExpiringDocumentsWidget,
  ByCountryWidget,
  ByTypeWidget,
} from "@/components/documents-hub/dashboard-widgets";

/**
 * Documents Hub — Dashboard (default landing, per the brief's own #1:
 * "Mặc định mở là Dashboard, thay vì list file"). Replaces the earlier
 * ComingSoon placeholder. Every widget here is a read over
 * documents.hub_entries (migration 085) or the Checklist Engine's own
 * tables directly — no new document storage, the existing, frozen
 * Document Checklist Engine remains the single source of truth.
 *
 * Same `documents.checklist.view` gate as Browse (RBAC navigation
 * audit).
 */
export default async function DocumentsHubDashboardPage() {
  const canView = await hasPermission("documents.checklist.view");
  if (!canView) {
    return (
      <EmptyState
        title="No access"
        description="You do not have documents.checklist.view. Ask a Branch Manager, HR, CEO, or Super Admin for access."
      />
    );
  }

  const [summary, recentlyUploaded, pendingVerification, expiring, missing] = await Promise.all([
    getHubDashboardSummary(),
    getRecentlyUploaded(),
    getPendingVerification(),
    getExpiringDocuments(90),
    getMissingDocuments(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex gap-4 border-b border-border">
        <Link href="/documents" className="pb-2 text-small text-neutral-500 hover:text-neutral-900">
          Browse
        </Link>
        <span className="border-b-2 border-primary pb-2 text-small font-medium text-primary">Dashboard</span>
      </div>

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-h1">Documents</h1>
          <p className="mt-1 text-body text-neutral-700">
            Every document across Students, Cases, Contracts, and Invoices — no folders, only metadata and
            filters.
          </p>
        </div>
        <Link href="/documents" className={buttonVariants({ variant: "primary" })}>
          Browse all Documents
        </Link>
      </div>

      <SummaryStrip summary={summary} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <RecentlyUploadedWidget entries={recentlyUploaded} />
        <MissingDocumentsWidget entries={missing} />
        <PendingVerificationWidget entries={pendingVerification} />
        <ExpiringDocumentsWidget entries={expiring} />
        <ByCountryWidget data={summary.byCountry} />
        <ByTypeWidget data={summary.byType} />
      </div>
    </div>
  );
}
