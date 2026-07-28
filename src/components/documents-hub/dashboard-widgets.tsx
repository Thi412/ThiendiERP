import Link from "next/link";
import type { HubEntry, MissingDocumentEntry } from "@/features/documents-hub/types";
import type { HubDashboardSummary } from "@/features/documents-hub/queries";
import { formatFileSize, daysUntil, entityHref } from "@/features/documents-hub/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function SummaryStrip({ summary }: { summary: HubDashboardSummary }) {
  const items = [
    { label: "Total Documents", value: summary.totalDocuments },
    { label: "Verified", value: `${summary.verifiedPercent}%` },
    { label: "Missing", value: summary.missingCount, tone: "danger" as const },
    { label: "Expired", value: summary.expiredCount, tone: "danger" as const },
    { label: "Pending Verification", value: summary.pendingVerificationCount, tone: "warning" as const },
    { label: "Storage Used", value: formatFileSize(summary.totalStorageBytes) },
  ];

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
      {items.map((item) => (
        <Card key={item.label}>
          <CardContent className="p-4">
            <p className="text-caption text-neutral-500">{item.label}</p>
            <p
              className={`text-h2 font-semibold ${item.tone === "danger" ? "text-danger" : item.tone === "warning" ? "text-warning" : ""}`}
            >
              {item.value}
            </p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function DocumentListWidget({
  title,
  entries,
  viewAllHref,
}: {
  title: string;
  entries: HubEntry[];
  viewAllHref: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <Link href={viewAllHref} className="text-small text-primary hover:underline">
          View all
        </Link>
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <p className="text-small text-neutral-500">Nothing here yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {entries.map((e) => {
              const href = entityHref(e.entityType, e.entityId);
              return (
                <li key={e.id} className="flex items-center justify-between text-small">
                  <div className="flex flex-col">
                    <span className="font-medium">{e.originalFilename ?? e.documentLabel}</span>
                    <span className="text-caption text-neutral-500">
                      {e.entityName ?? "—"} · {e.documentType ?? "Other"}
                    </span>
                  </div>
                  {href && (
                    <Link href={href} className="text-caption text-primary hover:underline">
                      Open
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function RecentlyUploadedWidget({ entries }: { entries: HubEntry[] }) {
  return <DocumentListWidget title="Recently Uploaded" entries={entries} viewAllHref="/documents" />;
}

export function PendingVerificationWidget({ entries }: { entries: HubEntry[] }) {
  return (
    <DocumentListWidget
      title="Pending Verification"
      entries={entries}
      viewAllHref="/documents?status=uploaded"
    />
  );
}

export function MissingDocumentsWidget({ entries }: { entries: MissingDocumentEntry[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Missing Documents</CardTitle>
        <Link href="/documents?status=pending" className="text-small text-primary hover:underline">
          View all
        </Link>
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <p className="text-small text-neutral-500">Nothing missing right now.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {entries.slice(0, 8).map((e) => {
              const href = entityHref(e.entityType, e.entityId);
              return (
                <li key={e.checklistInstanceItemId} className="flex items-center justify-between text-small">
                  <div className="flex flex-col">
                    <span className="font-medium">{e.label}</span>
                    <span className="text-caption text-neutral-500">{e.entityName ?? "—"}</span>
                  </div>
                  {href && (
                    <Link href={href} className="text-caption text-primary hover:underline">
                      Upload
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function ExpiringDocumentsWidget({ entries }: { entries: HubEntry[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Expiring Documents</CardTitle>
        <Link href="/documents?expiringWithinDays=90" className="text-small text-primary hover:underline">
          View all
        </Link>
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <p className="text-small text-neutral-500">Nothing expiring in the next 90 days.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {entries.slice(0, 8).map((e) => {
              const days = e.expiryDate ? daysUntil(e.expiryDate) : null;
              return (
                <li key={e.id} className="flex items-center justify-between text-small">
                  <div className="flex flex-col">
                    <span className="font-medium">{e.originalFilename ?? e.documentLabel}</span>
                    <span className="text-caption text-neutral-500">{e.entityName ?? "—"}</span>
                  </div>
                  <Badge
                    variant={days !== null && days < 0 ? "danger" : days !== null && days <= 30 ? "warning" : "info"}
                  >
                    {days !== null && days < 0 ? "Expired" : `${days} days left`}
                  </Badge>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function ByCountryWidget({ data }: { data: { country: string; count: number }[] }) {
  const total = data.reduce((sum, d) => sum + d.count, 0) || 1;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Documents by Country</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {data.length === 0 ? (
          <p className="text-small text-neutral-500">No country data yet.</p>
        ) : (
          data
            .sort((a, b) => b.count - a.count)
            .map((d) => (
              <div key={d.country} className="flex flex-col gap-1">
                <div className="flex justify-between text-small">
                  <span>{d.country}</span>
                  <span className="text-neutral-500">{d.count}</span>
                </div>
                <div className="h-2 rounded bg-neutral-100">
                  <div className="h-2 rounded bg-primary" style={{ width: `${(d.count / total) * 100}%` }} />
                </div>
              </div>
            ))
        )}
      </CardContent>
    </Card>
  );
}

export function ByTypeWidget({ data }: { data: { type: string; count: number }[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Documents by Type</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        {data.length === 0 ? (
          <p className="text-small text-neutral-500">No type data yet.</p>
        ) : (
          data
            .sort((a, b) => b.count - a.count)
            .map((d) => (
              <Badge key={d.type} variant="neutral">
                {d.type} ({d.count})
              </Badge>
            ))
        )}
      </CardContent>
    </Card>
  );
}
