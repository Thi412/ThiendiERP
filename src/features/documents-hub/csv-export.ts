/** Bulk Export (brief #9) — a CSV of the currently-selected rows' metadata (not the files themselves). Pure, synchronous, safe to call directly from a client component. */
export function buildDocumentsCsv(
  rows: {
    filename: string;
    entityName: string | null;
    documentType: string | null;
    country: string | null;
    status: string;
    expiryDate: string | null;
  }[],
): string {
  const header = "Filename,Entity,Document Type,Country,Status,Expiry Date";
  const lines = rows.map((r) =>
    [r.filename, r.entityName ?? "", r.documentType ?? "", r.country ?? "", r.status, r.expiryDate ?? ""]
      .map((v) => `"${String(v).replace(/"/g, '""')}"`)
      .join(","),
  );
  return [header, ...lines].join("\n");
}
