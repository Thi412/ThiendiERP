"use client";

import { useEffect, useState, useTransition } from "react";
import { X, Download, RotateCcw } from "lucide-react";
import type { HubEntry } from "@/features/documents-hub/types";
import {
  getDocumentTimelineAction,
  restoreVersionAction,
  updateDocumentMetadata,
} from "@/features/documents-hub/actions";
import type { DocumentTimelineEntry } from "@/features/documents-hub/queries";
import { formatFileSize } from "@/features/documents-hub/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Tab = "preview" | "metadata" | "timeline" | "versions";

const EVENT_LABEL: Record<string, string> = {
  DocumentUploaded: "Uploaded",
  DocumentReplaced: "Replaced",
  DocumentVerified: "Verified",
  DocumentRejected: "Rejected",
  DocumentDeleted: "Deleted",
  DocumentArchived: "Archived",
  DocumentUnarchived: "Unarchived",
  DocumentVersionRestored: "Version restored",
};

/**
 * Detail Panel (brief #10) — a slide-over, never a navigation. Preview
 * renders inline for PDF/image mime types (brief #12); anything else
 * offers a Download link instead of attempting an in-browser render.
 * Timeline (brief #11) is an activity feed, not a table, built from the
 * real events migration 088/089 now publishes.
 */
export function DocumentDetailPanel({
  entry,
  allVersions,
  onClose,
  onRefresh,
}: {
  entry: HubEntry | null;
  allVersions: HubEntry[];
  onClose: () => void;
  onRefresh: () => void;
}) {
  const [tab, setTab] = useState<Tab>("preview");
  const [timeline, setTimeline] = useState<DocumentTimelineEntry[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!entry) return;
    setTab("preview");
    getDocumentTimelineAction(entry.id, entry.checklistInstanceItemId).then(setTimeline);
  }, [entry]);

  useEffect(() => {
    function handleKeydown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeydown);
    return () => window.removeEventListener("keydown", handleKeydown);
  }, [onClose]);

  if (!entry) return null;

  const isPdf = entry.mimeType === "application/pdf";
  const isImage = entry.mimeType?.startsWith("image/");

  function restoreVersion(version: number) {
    startTransition(async () => {
      await restoreVersionAction(entry!.checklistInstanceItemId, version);
      onRefresh();
    });
  }

  function saveMetadata(fields: Parameters<typeof updateDocumentMetadata>[1]) {
    startTransition(async () => {
      await updateDocumentMetadata(entry!.id, fields);
      onRefresh();
    });
  }

  return (
    <div className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-border bg-background shadow-xl">
      <div className="flex items-center justify-between border-b border-border p-4">
        <h2 className="truncate font-semibold">{entry.originalFilename ?? entry.documentLabel}</h2>
        <button type="button" onClick={onClose} aria-label="Close">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex border-b border-border text-small">
        {(["preview", "metadata", "timeline", "versions"] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`flex-1 border-b-2 py-2 capitalize ${tab === t ? "border-primary font-medium text-primary" : "border-transparent text-neutral-500"}`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-auto p-4">
        {tab === "preview" && (
          <div className="flex flex-col gap-3">
            {isPdf && entry.storagePath ? (
              <PreviewFrame bucket={entry.bucket} storagePath={entry.storagePath} isPdf onLoaded={setPreviewUrl} />
            ) : isImage && entry.storagePath ? (
              <PreviewFrame
                bucket={entry.bucket}
                storagePath={entry.storagePath}
                isPdf={false}
                onLoaded={setPreviewUrl}
              />
            ) : (
              <p className="text-small text-neutral-500">
                No inline preview for this file type ({entry.mimeType ?? "unknown"}). Use Download instead.
              </p>
            )}
            {previewUrl && (
              <a
                href={previewUrl}
                download
                className="inline-flex items-center gap-1 text-small text-primary hover:underline"
              >
                <Download className="h-3.5 w-3.5" /> Download
              </a>
            )}
          </div>
        )}

        {tab === "metadata" && <MetadataForm entry={entry} onSave={saveMetadata} disabled={isPending} />}

        {tab === "timeline" && (
          <ul className="flex flex-col gap-3">
            {timeline.length === 0 ? (
              <p className="text-small text-neutral-500">No activity yet.</p>
            ) : (
              timeline.map((t, i) => (
                <li key={i} className="flex gap-2 text-small">
                  <div className="mt-1 h-2 w-2 flex-shrink-0 rounded-full bg-primary" />
                  <div>
                    <p className="font-medium">{EVENT_LABEL[t.eventName] ?? t.eventName}</p>
                    <p className="text-caption text-neutral-500">{new Date(t.createdAt).toLocaleString()}</p>
                  </div>
                </li>
              ))
            )}
          </ul>
        )}

        {tab === "versions" && (
          <ul className="flex flex-col gap-2">
            {allVersions
              .slice()
              .sort((a, b) => b.version - a.version)
              .map((v) => (
                <li
                  key={v.id}
                  className="flex items-center justify-between rounded border border-border p-2 text-small"
                >
                  <div>
                    <p className="font-medium">
                      v{v.version} {v.version === entry.version && <Badge variant="primary">Current</Badge>}
                    </p>
                    <p className="text-caption text-neutral-500">
                      {new Date(v.uploadedAt).toLocaleDateString()} · {formatFileSize(v.sizeBytes)}
                    </p>
                  </div>
                  {v.version !== Math.max(...allVersions.map((x) => x.version)) && (
                    <Button size="sm" variant="outline" disabled={isPending} onClick={() => restoreVersion(v.version)}>
                      <RotateCcw className="mr-1 h-3.5 w-3.5" /> Restore
                    </Button>
                  )}
                </li>
              ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function PreviewFrame({
  bucket,
  storagePath,
  isPdf,
  onLoaded,
}: {
  bucket: string;
  storagePath: string;
  isPdf: boolean;
  onLoaded: (url: string) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    import("@/lib/supabase/client").then(async ({ createClient }) => {
      const supabase = createClient();
      const { data } = await supabase.storage.from(bucket).createSignedUrl(storagePath, 300);
      if (data?.signedUrl) {
        setUrl(data.signedUrl);
        onLoaded(data.signedUrl);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bucket, storagePath]);

  if (!url) return <div className="h-64 animate-pulse rounded bg-neutral-100" />;
  if (isPdf) return <iframe src={url} className="h-96 w-full rounded border border-border" title="Document preview" />;
  // eslint-disable-next-line @next/next/no-img-element
  return (
    <img src={url} alt="Document preview" className="max-h-96 w-full rounded border border-border object-contain" />
  );
}

function MetadataForm({
  entry,
  onSave,
  disabled,
}: {
  entry: HubEntry;
  onSave: (fields: Parameters<typeof updateDocumentMetadata>[1]) => void;
  disabled: boolean;
}) {
  const [country, setCountry] = useState(entry.country ?? "");
  const [expiryDate, setExpiryDate] = useState(entry.expiryDate ?? "");
  const [issueDate, setIssueDate] = useState(entry.issueDate ?? "");
  const [tagsInput, setTagsInput] = useState(entry.tags.join(", "));

  return (
    <div className="flex flex-col gap-3 text-small">
      <div>
        <p className="text-caption text-neutral-500">Student / Case</p>
        <p className="font-medium">{entry.entityName ?? "—"}</p>
      </div>
      <div>
        <p className="text-caption text-neutral-500">Uploaded by</p>
        <p className="font-medium">{entry.uploadedBy ?? "—"}</p>
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-caption text-neutral-500">Country</label>
        <Input value={country} onChange={(e) => setCountry(e.target.value)} />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-caption text-neutral-500">Issue Date</label>
        <Input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-caption text-neutral-500">Expiry Date</label>
        <Input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-caption text-neutral-500">Tags (comma-separated)</label>
        <Input value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} />
      </div>
      <Button
        size="sm"
        disabled={disabled}
        onClick={() =>
          onSave({
            country: country || null,
            expiryDate: expiryDate || null,
            issueDate: issueDate || null,
            tags: tagsInput
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean),
          })
        }
      >
        Save
      </Button>
    </div>
  );
}
