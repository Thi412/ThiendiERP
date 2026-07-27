import type { HubFilters } from "./types";
import { DOCUMENT_TYPE_OPTIONS } from "./types";

/**
 * Smart Search v1 (confirmed scope: no AI, metadata-vocabulary parsing
 * only). Recognizes known document types, a fixed country list, and a
 * small set of status keywords by matching whole words in the query
 * against those vocabularies — no NLP model, no external call. Anything
 * left over after removing matched keywords falls back to plain text
 * search against document label/filename/entity name.
 *
 * Example: "passport canada expired" ->
 *   { documentType: "Passport", country: "Canada", isExpiredKeyword: true }
 *   "expired" isn't a checklist status — it's a derived, expiry_date-based
 *   state — so it's surfaced as its own flag for the caller to translate
 *   into an expiry_date <= today filter.
 */

const KNOWN_COUNTRIES = [
  "Canada",
  "France",
  "Germany",
  "Australia",
  "Belgium",
  "Malaysia",
  "United States",
  "United Kingdom",
  "New Zealand",
  "Vietnam",
] as const;

const STATUS_KEYWORDS: Record<string, HubFilters["status"]> = {
  verified: "verified",
  approved: "verified",
  pending: "uploaded",
  missing: "pending",
  rejected: "rejected",
};

export interface ParsedSearch extends HubFilters {
  isExpiredKeyword?: boolean;
}

export function parseSmartSearch(rawQuery: string): ParsedSearch {
  const query = rawQuery.trim();
  if (!query) return {};

  let remaining = ` ${query.toLowerCase()} `;
  const result: ParsedSearch = {};

  for (const type of DOCUMENT_TYPE_OPTIONS) {
    const needle = ` ${type.toLowerCase()} `;
    if (remaining.includes(needle)) {
      result.documentType = type;
      remaining = remaining.replace(needle, " ");
      break;
    }
  }

  for (const country of KNOWN_COUNTRIES) {
    const needle = ` ${country.toLowerCase()} `;
    if (remaining.includes(needle)) {
      result.country = country;
      remaining = remaining.replace(needle, " ");
      break;
    }
  }

  if (remaining.includes(" expired ")) {
    result.isExpiredKeyword = true;
    remaining = remaining.replace(" expired ", " ");
  }

  for (const [keyword, status] of Object.entries(STATUS_KEYWORDS)) {
    const needle = ` ${keyword} `;
    if (remaining.includes(needle)) {
      result.status = status;
      remaining = remaining.replace(needle, " ");
      break;
    }
  }

  const leftover = remaining.trim();
  if (leftover) {
    result.search = leftover;
  }

  return result;
}
