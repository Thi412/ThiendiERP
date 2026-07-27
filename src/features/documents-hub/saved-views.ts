import type { HubFilters } from "./types";

/**
 * The 8 default Saved Views (brief #5). Hard-coded, not rows in
 * documents.saved_views — they are identical for every company and never
 * need per-company editing, unlike a user's own custom views (which ARE
 * real rows — see actions.ts's createSavedView()).
 */
export interface DefaultSavedView {
  id: string;
  name: string;
  filters: HubFilters;
}

export const DEFAULT_SAVED_VIEWS: DefaultSavedView[] = [
  { id: "all", name: "All Documents", filters: {} },
  { id: "missing", name: "Missing Documents", filters: { status: "pending" } },
  { id: "expiring", name: "Expiring Soon", filters: { expiringWithinDays: 90 } },
  { id: "visa", name: "Visa Documents", filters: { documentType: "Visa" } },
  { id: "contracts", name: "Contracts", filters: { documentType: "Contract" } },
  { id: "finance", name: "Finance", filters: { entityType: "invoice" } },
  { id: "recent", name: "Recently Uploaded", filters: {} },
  { id: "verification", name: "Needs Review", filters: { status: "uploaded" } },
];
