"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createTemplateDraft } from "@/features/documents/template-actions";
import type { ChecklistModule } from "@/features/documents/templates";
import { CriteriaBuilder, criteriaEntriesToObject, type CriteriaEntry } from "./criteria-builder";
import { TemplateItemsEditor, type EditableTemplateItem } from "./template-items-editor";
import { ChecklistTemplatePreview } from "./checklist-template-preview";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

const MODULES: ChecklistModule[] = ["education", "immigration", "hr", "finance", "partnership"];

export function CreateTemplateForm() {
  const [module, setModule] = useState<ChecklistModule>("immigration");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [criteria, setCriteria] = useState<CriteriaEntry[]>([]);
  const [items, setItems] = useState<EditableTemplateItem[]>([
    { label: "", description: "", documentType: "", isRequired: true, sortOrder: 0, dueInDays: null },
  ]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function handleSubmit() {
    setError(null);
    startTransition(async () => {
      const result = await createTemplateDraft({
        module,
        name,
        description,
        criteria: criteriaEntriesToObject(criteria),
        items: items
          .filter((item) => item.label.trim())
          .map((item, index) => ({ ...item, sortOrder: index })),
      });

      if (result.success && result.templateId) {
        toast({ title: "Draft template created", variant: "success" });
        router.push(`/settings/checklist-templates/${result.templateId}`);
      } else {
        setError(result.error ?? "Could not create the template.");
      }
    });
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <label className="text-small font-medium">Module</label>
          <select
            value={module}
            onChange={(e) => setModule(e.target.value as ChecklistModule)}
            className="h-9 rounded-md border border-border bg-background px-3 text-body outline-none focus:ring-2 focus:ring-primary"
          >
            {MODULES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-small font-medium">Name</label>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Canada Study Permit" />
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-small font-medium">Description</label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
          className="rounded-md border border-border bg-background px-3 py-2 text-body outline-none focus:ring-2 focus:ring-primary"
        />
      </div>

      <CriteriaBuilder entries={criteria} onChange={setCriteria} />

      <TemplateItemsEditor items={items} onChange={setItems} />

      <ChecklistTemplatePreview items={items} />

      {error && (
        <p role="alert" className="text-small text-danger">
          {error}
        </p>
      )}

      <Button onClick={handleSubmit} disabled={isPending || !name.trim()} className="self-start">
        {isPending ? "Creating..." : "Create draft template"}
      </Button>
    </div>
  );
}
