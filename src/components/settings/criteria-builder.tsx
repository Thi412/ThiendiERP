"use client";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export interface CriteriaEntry {
  key: string;
  value: string;
}

/**
 * Criteria Builder — SRS-026's "Rule Engine" is Postgres's `@>` jsonb
 * containment operator (documents.create_checklist_instance(), migration
 * 044): a template applies when every key/value pair here is also present
 * in the case/enrollment's own context. An empty list = matches everything
 * in the module (a fallback/default template).
 */
export function CriteriaBuilder({
  entries,
  onChange,
}: {
  entries: CriteriaEntry[];
  onChange: (entries: CriteriaEntry[]) => void;
}) {
  function updateEntry(index: number, field: "key" | "value", value: string) {
    onChange(entries.map((entry, i) => (i === index ? { ...entry, [field]: value } : entry)));
  }

  function addEntry() {
    onChange([...entries, { key: "", value: "" }]);
  }

  function removeEntry(index: number) {
    onChange(entries.filter((_, i) => i !== index));
  }

  return (
    <div className="flex flex-col gap-2">
      <label className="text-small font-medium">
        Match criteria{" "}
        <span className="font-normal text-neutral-500">(leave empty to match everything in this module)</span>
      </label>

      {entries.map((entry, index) => (
        <div key={index} className="grid grid-cols-[1fr_1fr_auto] gap-2">
          <Input
            placeholder="key (e.g. country)"
            value={entry.key}
            onChange={(e) => updateEntry(index, "key", e.target.value)}
          />
          <Input
            placeholder="value (e.g. Canada)"
            value={entry.value}
            onChange={(e) => updateEntry(index, "value", e.target.value)}
          />
          <Button type="button" variant="ghost" size="sm" onClick={() => removeEntry(index)}>
            ✕
          </Button>
        </div>
      ))}

      <Button type="button" variant="outline" size="sm" onClick={addEntry} className="self-start">
        + Add criterion
      </Button>
    </div>
  );
}

export function criteriaEntriesToObject(entries: CriteriaEntry[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const entry of entries) {
    if (entry.key.trim()) {
      result[entry.key.trim()] = entry.value.trim();
    }
  }
  return result;
}

export function criteriaObjectToEntries(criteria: Record<string, string>): CriteriaEntry[] {
  return Object.entries(criteria).map(([key, value]) => ({ key, value }));
}
