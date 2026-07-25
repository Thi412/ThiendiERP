"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { Input } from "@/components/ui/input";

const STATUS_OPTIONS = ["new", "contacted", "consultation", "qualified", "closed_lost", "archived"] as const;
const SOURCE_OPTIONS = ["facebook", "tiktok", "google", "referral", "walk_in", "event", "partner", "other"] as const;
const SORT_OPTIONS = [
  { value: "created_at-desc", label: "Newest first" },
  { value: "created_at-asc", label: "Oldest first" },
  { value: "full_name-asc", label: "Name (A→Z)" },
  { value: "full_name-desc", label: "Name (Z→A)" },
  { value: "status-asc", label: "Status" },
] as const;

/**
 * Search/Filter/Sort — CRM Core phase, Milestone 2. Drives the URL's own
 * searchParams (never local-only state) so the Lead List page (a Server
 * Component) can do the actual filtering/sorting/pagination server-side,
 * against the real RLS-scoped query (features/crm/queries.ts's
 * getLeads()) — never a client-side filter over an already-fetched full
 * list, which would silently break as soon as the Lead count exceeds one
 * page.
 */
export function LeadListControls() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [searchValue, setSearchValue] = useState(searchParams.get("search") ?? "");
  const [, startTransition] = useTransition();

  function updateParam(key: string, value: string) {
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
    updateParam("search", searchValue);
  }

  const currentSort = `${searchParams.get("sortBy") ?? "created_at"}-${searchParams.get("sortDir") ?? "desc"}`;

  return (
    <div className="flex flex-wrap items-end gap-3">
      <form onSubmit={handleSearchSubmit} className="flex flex-col gap-1">
        <label htmlFor="lead-search" className="text-caption text-neutral-500">
          Search
        </label>
        <Input
          id="lead-search"
          value={searchValue}
          onChange={(e) => setSearchValue(e.target.value)}
          placeholder="Name, phone, or email..."
          className="w-56"
        />
      </form>

      <div className="flex flex-col gap-1">
        <label htmlFor="lead-status-filter" className="text-caption text-neutral-500">
          Status
        </label>
        <select
          id="lead-status-filter"
          value={searchParams.get("status") ?? ""}
          onChange={(e) => updateParam("status", e.target.value)}
          className="h-9 rounded-md border border-border bg-background px-3 text-small outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="">All statuses</option>
          {STATUS_OPTIONS.map((status) => (
            <option key={status} value={status}>
              {status.replace("_", " ")}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="lead-source-filter" className="text-caption text-neutral-500">
          Source
        </label>
        <select
          id="lead-source-filter"
          value={searchParams.get("source") ?? ""}
          onChange={(e) => updateParam("source", e.target.value)}
          className="h-9 rounded-md border border-border bg-background px-3 text-small outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="">All sources</option>
          {SOURCE_OPTIONS.map((source) => (
            <option key={source} value={source}>
              {source.replace("_", " ")}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="lead-sort" className="text-caption text-neutral-500">
          Sort
        </label>
        <select
          id="lead-sort"
          value={currentSort}
          onChange={(e) => {
            const [sortBy, sortDir] = e.target.value.split("-");
            const params = new URLSearchParams(searchParams.toString());
            params.set("sortBy", sortBy ?? "created_at");
            params.set("sortDir", sortDir ?? "desc");
            params.delete("page");
            startTransition(() => {
              router.push(`${pathname}?${params.toString()}`);
            });
          }}
          className="h-9 rounded-md border border-border bg-background px-3 text-small outline-none focus:ring-2 focus:ring-primary"
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
