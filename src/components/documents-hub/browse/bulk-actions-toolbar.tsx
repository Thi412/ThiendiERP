"use client";

import { useTransition } from "react";
import { Archive, ArchiveRestore, CheckCircle, Download, FileDown, Trash2, X } from "lucide-react";
import type { HubEntry } from "@/features/documents-hub/types";
import { bulkVerify, bulkArchive, bulkDelete, getBulkDownloadUrls } from "@/features/documents-hub/actions";
import { buildDocumentsCsv } from "@/features/documents-hub/csv-export";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

/**
 * Bulk toolbar (brief #8, #9) — only rendered when selectionCount > 0,
 * MVP action set confirmed: Archive/Verify/Delete/Export/Download. Move/
 * OCR/AI/Convert are explicitly out of scope this round.
 */
export function BulkActionsToolbar({
  selectedEntries,
  selectionCount,
  totalMatchingCount,
  onSelectAllMatching,
  onClear,
  onRefresh,
}: {
  selectedEntries: HubEntry[];
  selectionCount: number;
  totalMatchingCount: number;
  onSelectAllMatching: () => void;
  onClear: () => void;
  onRefresh: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();

  if (selectionCount === 0) return null;

  function report(label: string, result: { successCount: number; failures: { id: string; error: string }[] }) {
    if (result.failures.length === 0) {
      toast({ title: `${label}: ${result.successCount} succeeded`, variant: "success" });
    } else {
      toast({
        title: `${label}: ${result.successCount} succeeded, ${result.failures.length} failed`,
        description: result.failures[0]?.error,
        variant: "danger",
      });
    }
  }

  function handleVerify() {
    startTransition(async () => {
      const result = await bulkVerify(selectedEntries.map((e) => e.checklistInstanceItemId));
      report("Verify", result);
      onClear();
      onRefresh();
    });
  }

  function handleArchive() {
    startTransition(async () => {
      const result = await bulkArchive(selectedEntries.map((e) => e.id), true);
      report("Archive", result);
      onClear();
      onRefresh();
    });
  }

  function handleUnarchive() {
    startTransition(async () => {
      const result = await bulkArchive(selectedEntries.map((e) => e.id), false);
      report("Unarchive", result);
      onClear();
      onRefresh();
    });
  }

  function handleDelete() {
    if (!confirm(`Delete ${selectionCount} document(s)? This cannot be undone from the UI.`)) return;
    startTransition(async () => {
      const result = await bulkDelete(selectedEntries.map((e) => e.id));
      report("Delete", result);
      onClear();
      onRefresh();
    });
  }

  async function handleDownload() {
    const urls = await getBulkDownloadUrls(
      selectedEntries.map((e) => ({
        id: e.id,
        bucket: e.bucket,
        storagePath: e.storagePath,
        filename: e.originalFilename ?? e.documentLabel,
      })),
    );
    for (const u of urls) {
      if (u.url) window.open(u.url, "_blank");
    }
  }

  function handleExport() {
    const csv = buildDocumentsCsv(
      selectedEntries.map((e) => ({
        filename: e.originalFilename ?? e.documentLabel,
        entityName: e.entityName,
        documentType: e.documentType,
        country: e.country,
        status: e.itemStatus,
        expiryDate: e.expiryDate,
      })),
    );
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "documents-export.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-primary/30 bg-primary/5 px-4 py-2">
      <span className="text-small font-medium">{selectionCount} selected</span>
      {totalMatchingCount > selectionCount && (
        <button type="button" onClick={onSelectAllMatching} className="text-small text-primary hover:underline">
          Select all {totalMatchingCount} documents
        </button>
      )}
      <div className="ml-auto flex items-center gap-2">
        <Button size="sm" variant="outline" disabled={isPending} onClick={handleVerify}>
          <CheckCircle className="mr-1 h-3.5 w-3.5" /> Verify
        </Button>
        <Button size="sm" variant="outline" disabled={isPending} onClick={handleArchive}>
          <Archive className="mr-1 h-3.5 w-3.5" /> Archive
        </Button>
        <Button size="sm" variant="outline" disabled={isPending} onClick={handleUnarchive}>
          <ArchiveRestore className="mr-1 h-3.5 w-3.5" /> Unarchive
        </Button>
        <Button size="sm" variant="outline" disabled={isPending} onClick={handleDownload}>
          <Download className="mr-1 h-3.5 w-3.5" /> Download
        </Button>
        <Button size="sm" variant="outline" disabled={isPending} onClick={handleExport}>
          <FileDown className="mr-1 h-3.5 w-3.5" /> Export
        </Button>
        <Button size="sm" variant="danger" disabled={isPending} onClick={handleDelete}>
          <Trash2 className="mr-1 h-3.5 w-3.5" /> Delete
        </Button>
        <button
          type="button"
          onClick={onClear}
          className="text-neutral-400 hover:text-neutral-700"
          aria-label="Clear selection"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
