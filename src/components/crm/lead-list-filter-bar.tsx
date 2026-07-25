"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { LEAD_STATUS_LABEL } from "@/features/crm/types";

const STATUSES = ["new", "contacted", "consultation", "qualified", "closed_lost", "archived"] as const;
const SOURCES = ["facebook", "tiktok", "google", "referral", "walk_in", "event", "partner", "other"] as const;
const SORT_OPTIONS = [
  { value: "created_at:desc", label: "Newest first" },
  { value: "created_at:asc", label: "Oldest first" },
  { value: "full_name:asc", label: "Name (A-Z)" },
  { value: "status:asc", label: "Status" },
] as const;

/**
 * Lead List filter bar — CRM Core phase, Milestone 2. Search/status/
 * source/sort are all encoded in the URL's own searchParams (never
 * client-only state) so the list stays a real, shareable/bookmarkable,
 * server-rendered page — filtering doesn't turn this into a client-side
 * SPA table. RLS still governs the underlying visibility; a filter only
 * narrows within what the caller can already see.
 */
export function LeadListFilterBar() {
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
          placeholder="Search name, phone, email..."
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
            {LEAD_STATUS_LABEL[s]}
          </option>
        ))}
      </select>

      <select
        value={searchParams.get("source") ?? ""}
        onChange={(e) => updateParam("source", e.target.value || null)}
        className="h-9 rounded-md border border-border bg-background px-3 text-small capitalize outline-none focus:ring-2 focus:ring-primary"
      >
        <option value="">All sources</option>
        {SOURCES.map((s) => (
          <option key={s} value={s} className="capitalize">
            {s.replace("_", " ")}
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
