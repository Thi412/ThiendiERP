import Link from "next/link";
import { getSavedViews } from "@/features/documents-hub/queries";
import { hasPermission } from "@/lib/auth/permissions";
import { DocumentsBrowseShell } from "@/components/documents-hub/browse/browse-shell";

/**
 * Documents Hub — Browse (confirmed default landing page, reversing the
 * earlier Dashboard-first plan per the product decision: "trong vận hành
 * hằng ngày, nhân viên mở Documents chủ yếu để tìm tài liệu... không
 * phải để xem KPI"). Dashboard is now the secondary tab at
 * /documents/dashboard.
 */
export default async function DocumentsBrowsePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; expiringWithinDays?: string }>;
}) {
  const params = await searchParams;
  const [savedViews, canBulkAct] = await Promise.all([getSavedViews(), hasPermission("documents.checklist.verify")]);

  const initialFilters = {
    status: params.status as "pending" | "uploaded" | "verified" | "rejected" | undefined,
    expiringWithinDays: params.expiringWithinDays ? Number(params.expiringWithinDays) : undefined,
  };

  return (
    <div className="flex h-[calc(100vh-6rem)] flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex gap-4 border-b border-border">
          <span className="border-b-2 border-primary pb-2 text-small font-medium text-primary">Browse</span>
          <Link href="/documents/dashboard" className="pb-2 text-small text-neutral-500 hover:text-neutral-900">
            Dashboard
          </Link>
        </div>
      </div>

      <DocumentsBrowseShell initialSavedViews={savedViews} canBulkAct={canBulkAct} initialFilters={initialFilters} />
    </div>
  );
}
