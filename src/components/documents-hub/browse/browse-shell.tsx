"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { HubEntry, HubFilters } from "@/features/documents-hub/types";
import type { SavedView } from "@/features/documents-hub/queries";
import { searchHubEntriesAction, getVersionsForChecklistItemAction } from "@/features/documents-hub/actions";
import type { ParsedSearch } from "@/features/documents-hub/smart-search-parser";
import { DocumentsSearchBar } from "./search-bar";
import { FilterSidebar, EMPTY_SIDEBAR_FILTERS, type SidebarFilterState } from "./filter-sidebar";
import { SavedViewsSidebar } from "./saved-views-sidebar";
import { DocumentsTable, type SortField } from "./documents-table";
import { BulkActionsToolbar } from "./bulk-actions-toolbar";
import { DocumentDetailPanel } from "./detail-panel";

const PAGE_SIZE = 50;

function sidebarToFilters(sidebar: SidebarFilterState): HubFilters {
  return {
    documentTypes: sidebar.documentTypes.length ? sidebar.documentTypes : undefined,
    countries: sidebar.countries.length ? sidebar.countries : undefined,
    statuses: sidebar.statuses.length ? (sidebar.statuses as HubFilters["statuses"]) : undefined,
    entityTypes: sidebar.entityTypes.length ? sidebar.entityTypes : undefined,
  };
}

/**
 * Browse Shell — the confirmed default landing page (per the product
 * decision reversing the original Dashboard-first plan). This is a
 * deliberate, isolated exception to this app's usual searchParams+Server
 * Component list-page pattern: search/filter/sort/pagination/bulk
 * actions here only ever re-fetch and re-render the table subtree, never
 * trigger a page navigation, per the brief's "no full page reload"
 * requirement (#2).
 */
export function DocumentsBrowseShell({
  initialSavedViews,
  canBulkAct,
  initialFilters,
}: {
  initialSavedViews: SavedView[];
  canBulkAct: boolean;
  initialFilters?: HubFilters;
}) {
  const [searchFilters, setSearchFilters] = useState<HubFilters & Pick<ParsedSearch, "isExpiredKeyword">>(
    initialFilters ?? {},
  );
  const [sidebarFilters, setSidebarFilters] = useState<SidebarFilterState>(EMPTY_SIDEBAR_FILTERS);
  const [savedViews] = useState(initialSavedViews);
  const [activeViewId, setActiveViewId] = useState<string | null>("all");

  const [entries, setEntries] = useState<HubEntry[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [sortBy, setSortBy] = useState<SortField>("uploaded_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [density, setDensity] = useState<"compact" | "comfortable">("comfortable");
  const [hiddenColumns, setHiddenColumns] = useState<Set<string>>(new Set());

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [detailEntry, setDetailEntry] = useState<HubEntry | null>(null);
  const [detailVersions, setDetailVersions] = useState<HubEntry[]>([]);

  const combinedFilters = useMemo<HubFilters & Pick<ParsedSearch, "isExpiredKeyword">>(
    () => ({
      ...sidebarToFilters(sidebarFilters),
      ...searchFilters,
      page,
      pageSize: PAGE_SIZE,
      sortBy,
      sortDir,
    }),
    [sidebarFilters, searchFilters, page, sortBy, sortDir],
  );

  const refresh = useCallback(() => {
    setLoading(true);
    searchHubEntriesAction(combinedFilters)
      .then((result) => {
        setEntries(result.entries);
        setTotalCount(result.totalCount);
      })
      .finally(() => setLoading(false));
  }, [combinedFilters]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Keyboard shortcuts (brief #14): Ctrl+A select page.
  useEffect(() => {
    function handleKeydown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      if ((e.ctrlKey || e.metaKey) && e.key === "a") {
        e.preventDefault();
        setSelectedIds(new Set(entries.map((en) => en.id)));
      }
    }
    window.addEventListener("keydown", handleKeydown);
    return () => window.removeEventListener("keydown", handleKeydown);
  }, [entries]);

  function selectSavedView(view: { id: string; filters: HubFilters }) {
    setActiveViewId(view.id);
    setSearchFilters(view.filters);
    setSidebarFilters(EMPTY_SIDEBAR_FILTERS);
    setPage(1);
  }

  function openDetail(entry: HubEntry) {
    setDetailEntry(entry);
    getVersionsForChecklistItemAction(entry.checklistInstanceItemId).then(setDetailVersions);
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAllVisible() {
    setSelectedIds((prev) => {
      const allSelected = entries.length > 0 && entries.every((e) => prev.has(e.id));
      if (allSelected) return new Set();
      return new Set(entries.map((e) => e.id));
    });
  }

  async function selectAllMatching() {
    // Capped fetch of every matching id (brief #8's "Select all N
    // documents") rather than a separate filter-based bulk pathway.
    const result = await searchHubEntriesAction({ ...combinedFilters, page: 1, pageSize: 5000 });
    setSelectedIds(new Set(result.entries.map((e) => e.id)));
  }

  const selectedEntries = entries.filter((e) => selectedIds.has(e.id));
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="flex h-full flex-col gap-4">
      <DocumentsSearchBar
        onChange={(f) => {
          setSearchFilters(f);
          setActiveViewId(null);
          setPage(1);
        }}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[220px_220px_1fr]">
        <aside className="hidden lg:block">
          <SavedViewsSidebar
            customViews={savedViews}
            activeViewId={activeViewId}
            onSelect={selectSavedView}
            onRefresh={() => {
              /* saved view list re-syncs on next page load; acceptable for v1 */
            }}
          />
        </aside>

        <aside className="hidden lg:block">
          <FilterSidebar
            value={sidebarFilters}
            onChange={(next) => {
              setSidebarFilters(next);
              setActiveViewId(null);
              setPage(1);
            }}
          />
        </aside>

        <div className="flex flex-col gap-3">
          {canBulkAct && (
            <BulkActionsToolbar
              selectedEntries={selectedEntries}
              selectionCount={selectedIds.size}
              totalMatchingCount={totalCount}
              onSelectAllMatching={selectAllMatching}
              onClear={() => setSelectedIds(new Set())}
              onRefresh={refresh}
            />
          )}

          <div className="flex items-center justify-between text-caption text-neutral-500">
            <span>{totalCount} documents</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDensity(density === "compact" ? "comfortable" : "compact")}
                className="hover:text-neutral-900"
              >
                Density: {density}
              </button>
              <ColumnVisibilityMenu hidden={hiddenColumns} onChange={setHiddenColumns} />
            </div>
          </div>

          <DocumentsTable
            entries={entries}
            loading={loading}
            selectedIds={selectedIds}
            onToggleSelect={toggleSelect}
            onToggleSelectAllVisible={toggleSelectAllVisible}
            onOpenDetail={openDetail}
            sortBy={sortBy}
            sortDir={sortDir}
            onSort={(field) => {
              if (field === sortBy) setSortDir(sortDir === "asc" ? "desc" : "asc");
              else {
                setSortBy(field);
                setSortDir("asc");
              }
            }}
            density={density}
            hiddenColumns={hiddenColumns}
          />

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 text-small">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="disabled:opacity-40"
              >
                Previous
              </button>
              <span>
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>

      {detailEntry && (
        <DocumentDetailPanel
          entry={detailEntry}
          allVersions={detailVersions}
          onClose={() => setDetailEntry(null)}
          onRefresh={() => {
            refresh();
            getVersionsForChecklistItemAction(detailEntry.checklistInstanceItemId).then(setDetailVersions);
          }}
        />
      )}
    </div>
  );
}

function ColumnVisibilityMenu({ hidden, onChange }: { hidden: Set<string>; onChange: (next: Set<string>) => void }) {
  const [open, setOpen] = useState(false);
  const columns = [
    { key: "entity", label: "Student / Case" },
    { key: "country", label: "Country" },
    { key: "type", label: "Category" },
    { key: "expiry", label: "Expiry" },
    { key: "version", label: "Version" },
    { key: "uploaded", label: "Uploaded" },
  ];

  function toggle(key: string) {
    const next = new Set(hidden);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onChange(next);
  }

  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen(!open)} className="hover:text-neutral-900">
        Columns
      </button>
      {open && (
        <div className="absolute right-0 top-6 z-10 w-44 rounded-md border border-border bg-background p-2 shadow-md">
          {columns.map((c) => (
            <label key={c.key} className="flex cursor-pointer items-center gap-2 py-1 text-small">
              <input type="checkbox" checked={!hidden.has(c.key)} onChange={() => toggle(c.key)} />
              {c.label}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
