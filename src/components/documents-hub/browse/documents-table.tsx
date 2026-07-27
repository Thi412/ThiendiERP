"use client";

import { useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown, ArrowUp, FileText } from "lucide-react";
import type { HubEntry } from "@/features/documents-hub/types";
import { STATUS_LABEL, STATUS_BADGE_VARIANT } from "@/features/documents-hub/types";
import { Badge } from "@/components/ui/badge";

export type SortField = "uploaded_at" | "document_label" | "expiry_date" | "item_status";

interface Column {
  key: string;
  label: string;
  sortField?: SortField;
  width: string;
}

const DEFAULT_COLUMNS: Column[] = [
  { key: "name", label: "Document", sortField: "document_label", width: "minmax(220px, 2fr)" },
  { key: "entity", label: "Student / Case", width: "minmax(160px, 1fr)" },
  { key: "country", label: "Country", width: "110px" },
  { key: "type", label: "Category", width: "140px" },
  { key: "status", label: "Status", sortField: "item_status", width: "150px" },
  { key: "expiry", label: "Expiry", sortField: "expiry_date", width: "110px" },
  { key: "version", label: "Version", width: "80px" },
  { key: "uploaded", label: "Uploaded", sortField: "uploaded_at", width: "110px" },
];

/**
 * Virtualized document table (brief #3, #7). Only visible rows are ever
 * rendered — @tanstack/react-virtual, a real npm dependency (this is a
 * deployed Next.js app, not a sandboxed chat artifact), so this scales
 * to tens of thousands of rows without a re-render cost per row added.
 * Density (compact/comfortable) and hide/show columns are supported;
 * drag-to-resize is deferred (see the accompanying report) in favor of a
 * fixed, sensible column grid.
 */
export function DocumentsTable({
  entries,
  loading,
  selectedIds,
  onToggleSelect,
  onToggleSelectAllVisible,
  onOpenDetail,
  sortBy,
  sortDir,
  onSort,
  density,
  hiddenColumns,
}: {
  entries: HubEntry[];
  loading: boolean;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onToggleSelectAllVisible: () => void;
  onOpenDetail: (entry: HubEntry) => void;
  sortBy: SortField;
  sortDir: "asc" | "desc";
  onSort: (field: SortField) => void;
  density: "compact" | "comfortable";
  hiddenColumns: Set<string>;
}) {
  const parentRef = useRef<HTMLDivElement>(null);
  const columns = DEFAULT_COLUMNS.filter((c) => !hiddenColumns.has(c.key));
  const rowHeight = density === "compact" ? 36 : 48;

  const virtualizer = useVirtualizer({
    count: entries.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => rowHeight,
    overscan: 12,
  });

  const gridTemplate = `32px ${columns.map((c) => c.width).join(" ")}`;
  const allVisibleSelected = entries.length > 0 && entries.every((e) => selectedIds.has(e.id));

  if (!loading && entries.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-16 text-center text-neutral-500">
        <FileText className="h-10 w-10 text-neutral-300" />
        <p className="font-medium">No documents match these filters</p>
        <p className="text-small">Try clearing a filter or searching a different term.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-md border border-border">
      <div
        className="grid items-center border-b border-border bg-neutral-50 text-caption font-medium text-neutral-600"
        style={{ gridTemplateColumns: gridTemplate }}
      >
        <div className="flex items-center justify-center py-2">
          <input
            type="checkbox"
            checked={allVisibleSelected}
            onChange={onToggleSelectAllVisible}
            className="h-3.5 w-3.5"
          />
        </div>
        {columns.map((col) => (
          <button
            key={col.key}
            type="button"
            disabled={!col.sortField}
            onClick={() => col.sortField && onSort(col.sortField)}
            className={`flex items-center gap-1 py-2 pr-2 text-left ${col.sortField ? "cursor-pointer hover:text-neutral-900" : "cursor-default"}`}
          >
            {col.label}
            {col.sortField === sortBy &&
              (sortDir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
          </button>
        ))}
      </div>

      <div ref={parentRef} className="max-h-[600px] overflow-auto">
        {loading ? (
          <div className="flex flex-col gap-1 p-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-9 animate-pulse rounded bg-neutral-100" />
            ))}
          </div>
        ) : (
          <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const entry = entries[virtualRow.index]!;
              const selected = selectedIds.has(entry.id);
              return (
                <div
                  key={entry.id}
                  className={`absolute left-0 top-0 grid w-full cursor-pointer items-center border-b border-border text-small hover:bg-neutral-50 ${selected ? "bg-primary/5" : ""}`}
                  style={{
                    height: virtualRow.size,
                    transform: `translateY(${virtualRow.start}px)`,
                    gridTemplateColumns: gridTemplate,
                  }}
                  onClick={() => onOpenDetail(entry)}
                >
                  <div className="flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => onToggleSelect(entry.id)}
                      className="h-3.5 w-3.5"
                    />
                  </div>
                  {columns.map((col) => (
                    <div key={col.key} className="truncate py-1 pr-2">
                      {renderCell(col.key, entry)}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function renderCell(key: string, entry: HubEntry) {
  switch (key) {
    case "name":
      return <span className="font-medium">{entry.originalFilename ?? entry.documentLabel}</span>;
    case "entity":
      return entry.entityName ?? "—";
    case "country":
      return entry.country ?? "—";
    case "type":
      return entry.documentType ?? "Other";
    case "status":
      return <Badge variant={STATUS_BADGE_VARIANT[entry.itemStatus]}>{STATUS_LABEL[entry.itemStatus]}</Badge>;
    case "expiry":
      return entry.expiryDate ? new Date(entry.expiryDate).toLocaleDateString() : "—";
    case "version":
      return `v${entry.version}`;
    case "uploaded":
      return new Date(entry.uploadedAt).toLocaleDateString();
    default:
      return null;
  }
}

export { DEFAULT_COLUMNS };
