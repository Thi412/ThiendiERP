"use client";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export interface EditableTemplateItem {
  label: string;
  description: string;
  documentType: string;
  isRequired: boolean;
  sortOrder: number;
  dueInDays: number | null;
}

export function TemplateItemsEditor({
  items,
  onChange,
}: {
  items: EditableTemplateItem[];
  onChange: (items: EditableTemplateItem[]) => void;
}) {
  function updateItem(index: number, field: keyof EditableTemplateItem, value: string | boolean | number | null) {
    onChange(items.map((item, i) => (i === index ? { ...item, [field]: value } : item)));
  }

  function addItem() {
    onChange([
      ...items,
      { label: "", description: "", documentType: "", isRequired: true, sortOrder: items.length, dueInDays: null },
    ]);
  }

  function removeItem(index: number) {
    onChange(items.filter((_, i) => i !== index));
  }

  return (
    <div className="flex flex-col gap-3">
      <label className="text-small font-medium">Checklist items</label>

      {items.map((item, index) => (
        <div
          key={index}
          className="grid grid-cols-[2fr_1.5fr_1fr_auto_auto] items-end gap-2 rounded-md border border-border p-2"
        >
          <div className="flex flex-col gap-1">
            <span className="text-caption text-neutral-500">Label</span>
            <Input value={item.label} onChange={(e) => updateItem(index, "label", e.target.value)} />
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-caption text-neutral-500">Document type</span>
            <Input
              value={item.documentType}
              onChange={(e) => updateItem(index, "documentType", e.target.value)}
              placeholder="e.g. Passport"
            />
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-caption text-neutral-500">Due in (days)</span>
            <Input
              type="number"
              value={item.dueInDays ?? ""}
              onChange={(e) => updateItem(index, "dueInDays", e.target.value ? Number(e.target.value) : null)}
            />
          </div>
          <label className="flex items-center gap-1 text-caption">
            <input
              type="checkbox"
              checked={item.isRequired}
              onChange={(e) => updateItem(index, "isRequired", e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            Required
          </label>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => removeItem(index)}
            disabled={items.length === 1}
          >
            ✕
          </Button>
        </div>
      ))}

      <Button type="button" variant="outline" size="sm" onClick={addItem} className="self-start">
        + Add item
      </Button>
    </div>
  );
}
