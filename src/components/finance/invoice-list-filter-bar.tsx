"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { INVOICE_STATUS_LABEL } from "@/features/finance/types";

const STATUSES = ["issued", "partially_paid", "paid", "overdue", "cancelled"] as const;
const SORT_OPTIONS = [
  { value: "created_at:desc", label: "Newest first" },
  { value: "created_at:asc", label: "Oldest first" },
  { value: "total_amount:desc", label: "Highest value" },
] as const;

/** Invoice List filter bar — CRM Core phase, Milestone 10. Fifth occurrence of this pattern (Lead/Opportunity/Student/Case/Invoice) — flagged as a deferred cleanup candidate, same note as StudentListFilterBar. */
export function InvoiceListFilterBar() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [search, setSearch] = useState(searchParams.get("q") ?? "");
  const [, startTransition] = useTransition();

  function updateParam(key: string, value: string | null) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
    params.delete("page");
    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`);
    });
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    updateParam("q", search || null);
  }

  const currentSort = `${searchParams.get("sortBy") ?? "created_at"}:${searchParams.get("sortDir") ?? "desc"}`;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <form onSubmit={handleSearchSubmit} className="flex gap-2">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search invoice number..."
          className="w-64"
        />
      </form>

      <select
        value={searchParams.get("status") ?? ""}
        onChange={(e) => updateParam("status", e.target.value || null)}
        className="h-9 rounded-md border border-border bg-background px-3 text-small outline-none focus:ring-2 focus:ring-primary"
      >
        <option value="">All statuses</option>
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {INVOICE_STATUS_LABEL[s]}
          </option>
        ))}
      </select>

      <select
        value={currentSort}
        onChange={(e) => {
          const [sortBy, sortDir] = e.target.value.split(":");
          const params = new URLSearchParams(searchParams.toString());
          if (sortBy) params.set("sortBy", sortBy);
          if (sortDir) params.set("sortDir", sortDir);
          params.delete("page");
          startTransition(() => {
            router.push(`${pathname}?${params.toString()}`);
          });
        }}
        className="h-9 rounded-md border border-border bg-background px-3 text-small outline-none focus:ring-2 focus:ring-primary"
      >
        {SORT_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}
