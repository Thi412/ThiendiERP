import Link from "next/link";
import { getInvoicesList, getRevenueSummary } from "@/features/finance/queries";
import type { Invoice } from "@/features/finance/types";
import { EmptyState } from "@/components/ui/empty-state";
import { InvoiceListFilterBar } from "@/components/finance/invoice-list-filter-bar";
import { InvoiceListTable } from "@/components/finance/invoice-list-table";
import { RevenueSummaryCard } from "@/components/finance/revenue-summary-card";
import { Pagination } from "@/components/crm/pagination";

const PAGE_SIZE = 20;

/**
 * Invoice List + Revenue Dashboard — CRM Core phase, Milestone 10.
 * Replaces the Phase 1 ComingSoon placeholder. Invoices are still only
 * ever CREATED by the Finance ContractSigned subscriber — this milestone
 * adds the first real Finance mutations (recordPayment/cancelInvoice, on
 * the Detail page), not Invoice creation.
 */
export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; sortBy?: string; sortDir?: string; page?: string }>;
}) {
  const params = await searchParams;
  const page = Number(params.page ?? "1") || 1;

  const [{ invoices, totalCount }, revenueSummary] = await Promise.all([
    getInvoicesList({
      search: params.q,
      status: params.status as Invoice["status"] | undefined,
      sortBy: (params.sortBy as "created_at" | "invoice_number" | "status" | "total_amount" | undefined) ?? "created_at",
      sortDir: (params.sortDir as "asc" | "desc" | undefined) ?? "desc",
      page,
      pageSize: PAGE_SIZE,
    }),
    getRevenueSummary(),
  ]);

  const hasActiveFilters = Boolean(params.q || params.status);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-h1">Finance</h1>
        <p className="mt-1 text-body text-neutral-700">
          Invoices are created automatically when a Contract is signed. Open an Invoice below to record
          payments.
        </p>
      </div>

      <RevenueSummaryCard summary={revenueSummary} />

      <InvoiceListFilterBar />

      {invoices.length === 0 ? (
        <EmptyState
          title={hasActiveFilters ? "No Invoices match these filters" : "No Invoices yet"}
          description={
            hasActiveFilters
              ? "Try a different search term or clear the filters."
              : "Invoices are created automatically when a Contract is signed."
          }
          action={
            <Link href="/crm/opportunities" className="text-primary hover:underline">
              View Opportunities
            </Link>
          }
        />
      ) : (
        <>
          <InvoiceListTable invoices={invoices} />
          <Pagination page={page} pageSize={PAGE_SIZE} totalCount={totalCount} />
        </>
      )}
    </div>
  );
}
