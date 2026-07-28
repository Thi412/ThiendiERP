"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { DOCUMENT_TYPE_OPTIONS } from "@/features/documents-hub/types";

const COUNTRIES = ["Canada", "France", "Germany", "Australia", "Belgium", "Malaysia"];
const STATUSES = [
  { value: "pending", label: "Missing" },
  { value: "uploaded", label: "Pending Verification" },
  { value: "verified", label: "Verified" },
  { value: "rejected", label: "Rejected" },
];
const ENTITY_TYPES = [
  { value: "education_enrollment", label: "Student" },
  { value: "immigration_case", label: "Immigration Case" },
];

export interface SidebarFilterState {
  documentTypes: string[];
  countries: string[];
  statuses: string[];
  entityTypes: string[];
}

export const EMPTY_SIDEBAR_FILTERS: SidebarFilterState = {
  documentTypes: [],
  countries: [],
  statuses: [],
  entityTypes: [],
};

function FilterGroup({
  title,
  options,
  selected,
  onToggle,
}: {
  title: string;
  options: { value: string; label: string }[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  const [open, setOpen] = useState(true);

  return (
    <div className="border-b border-border pb-3">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between py-2 text-small font-medium"
      >
        <span>
          {title}
          {selected.length > 0 && <span className="ml-1 text-caption text-primary">({selected.length})</span>}
        </span>
        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
      </button>
      {open && (
        <div className="flex flex-col gap-1 pl-1">
          {options.map((opt) => (
            <label key={opt.value} className="flex cursor-pointer items-center gap-2 text-small">
              <input
                type="checkbox"
                checked={selected.includes(opt.value)}
                onChange={() => onToggle(opt.value)}
                className="h-3.5 w-3.5 rounded border-border"
              />
              {opt.label}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

/** Filter Sidebar (brief #5) — multi-select groups, not long dropdowns. Every group combines with AND semantics; within a group, OR (any checked type/country matches). */
export function FilterSidebar({
  value,
  onChange,
}: {
  value: SidebarFilterState;
  onChange: (next: SidebarFilterState) => void;
}) {
  function toggle(key: keyof SidebarFilterState, val: string) {
    const current = value[key];
    const next = current.includes(val) ? current.filter((v) => v !== val) : [...current, val];
    onChange({ ...value, [key]: next });
  }

  const hasAnyFilter = Object.values(value).some((arr) => arr.length > 0);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-small font-semibold">Filters</span>
        {hasAnyFilter && (
          <button
            type="button"
            onClick={() => onChange(EMPTY_SIDEBAR_FILTERS)}
            className="text-caption text-primary hover:underline"
          >
            Clear all
          </button>
        )}
      </div>

      <FilterGroup
        title="Category"
        options={DOCUMENT_TYPE_OPTIONS.map((t) => ({ value: t, label: t }))}
        selected={value.documentTypes}
        onToggle={(v) => toggle("documentTypes", v)}
      />
      <FilterGroup
        title="Country"
        options={COUNTRIES.map((c) => ({ value: c, label: c }))}
        selected={value.countries}
        onToggle={(v) => toggle("countries", v)}
      />
      <FilterGroup title="Status" options={STATUSES} selected={value.statuses} onToggle={(v) => toggle("statuses", v)} />
      <FilterGroup
        title="Owner"
        options={ENTITY_TYPES}
        selected={value.entityTypes}
        onToggle={(v) => toggle("entityTypes", v)}
      />
    </div>
  );
}
