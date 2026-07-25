import type { EditableTemplateItem } from "./template-items-editor";
import { Badge } from "@/components/ui/badge";

/**
 * Preview — SRS-026's requirement to see a checklist "before activating"
 * a template. Purely a rendering of the template's own items as they
 * would appear on a real checklist instance (components/documents/
 * checklist-card.tsx) — no instance is actually created just to preview.
 */
export function ChecklistTemplatePreview({ items }: { items: EditableTemplateItem[] }) {
  const validItems = items.filter((item) => item.label.trim());

  if (validItems.length === 0) {
    return <p className="text-small text-neutral-500">Add at least one item to see a preview.</p>;
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-dashed border-border p-4">
      <p className="mb-1 text-caption font-medium uppercase tracking-wide text-neutral-500">
        Preview — how this checklist will look once instantiated
      </p>
      {validItems.map((item, index) => (
        <div key={index} className="flex items-center justify-between border-b border-border py-2 last:border-b-0">
          <div>
            <span className="font-medium">{item.label}</span>
            {item.isRequired && <span className="ml-1 text-danger">*</span>}
            {item.documentType && (
              <span className="ml-2 text-caption text-neutral-500">({item.documentType})</span>
            )}
            {item.dueInDays !== null && (
              <span className="ml-2 text-caption text-neutral-500">due in {item.dueInDays} days</span>
            )}
          </div>
          <Badge variant="neutral">Pending</Badge>
        </div>
      ))}
    </div>
  );
}
