"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { parseSmartSearch } from "@/features/documents-hub/smart-search-parser";
import type { HubFilters } from "@/features/documents-hub/types";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

/**
 * Search-first landing (brief #1) + token display (brief #4): as the
 * user types, recognized document type/country/status/expired keywords
 * are shown as chips so they know what the parser understood; anything
 * left over becomes a plain text search. Debounced 300ms (brief #3)
 * before the parsed filters are pushed up to the table.
 */
export function DocumentsSearchBar({
  onChange,
}: {
  onChange: (filters: HubFilters & { isExpiredKeyword?: boolean }) => void;
}) {
  const [raw, setRaw] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  const parsed = parseSmartSearch(raw);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      onChange(parsed);
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw]);

  useEffect(() => {
    function handleKeydown(e: KeyboardEvent) {
      if (e.key === "/" && document.activeElement !== inputRef.current) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", handleKeydown);
    return () => window.removeEventListener("keydown", handleKeydown);
  }, []);

  const tokens = [parsed.documentType, parsed.country, parsed.isExpiredKeyword ? "Expired" : undefined, parsed.status].filter(
    Boolean,
  ) as string[];

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <Input
          ref={inputRef}
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          placeholder="Search documents... (try: passport canada expired)"
          className="pr-8 text-body"
        />
        {raw && (
          <button
            type="button"
            onClick={() => setRaw("")}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600"
            aria-label="Clear search"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      {tokens.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {tokens.map((t) => (
            <Badge key={t} variant="primary">
              {t}
            </Badge>
          ))}
          {parsed.search && <Badge variant="neutral">Text: &quot;{parsed.search}&quot;</Badge>}
        </div>
      )}
    </div>
  );
}
