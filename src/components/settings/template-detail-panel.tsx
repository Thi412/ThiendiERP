"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { TemplateItemDraft, TemplateVersion } from "@/features/documents/templates";
import {
  activateTemplate,
  cloneTemplateAsNewVersion,
  deactivateTemplate,
  updateTemplateItems,
  updateTemplateMeta,
} from "@/features/documents/template-actions";
import {
  CriteriaBuilder,
  criteriaEntriesToObject,
  criteriaObjectToEntries,
  type CriteriaEntry,
} from "./criteria-builder";
import { TemplateItemsEditor, type EditableTemplateItem } from "./template-items-editor";
import { ChecklistTemplatePreview } from "./checklist-template-preview";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";

function toEditable(items: TemplateItemDraft[]): EditableTemplateItem[] {
  return items.map((item) => ({
    label: item.label,
    description: item.description,
    documentType: item.documentType,
    isRequired: item.isRequired,
    sortOrder: item.sortOrder,
    dueInDays: item.dueInDays,
  }));
}

export function TemplateDetailPanel({
  version,
  initialItems,
  versionNumber,
}: {
  version: TemplateVersion;
  initialItems: TemplateItemDraft[];
  versionNumber: number;
}) {
  const [criteria, setCriteria] = useState<CriteriaEntry[]>(criteriaObjectToEntries(version.criteria));
  const [items, setItems] = useState<EditableTemplateItem[]>(toEditable(initialItems));
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function runAction(
    action: () => Promise<{ success: boolean; error?: string; templateId?: string }>,
    message: string,
  ) {
    startTransition(async () => {
      const result = await action();
      if (result.success) {
        toast({ title: message, variant: "success" });
        if (result.templateId && result.templateId !== version.id) {
          router.push(`/settings/checklist-templates/${result.templateId}`);
        } else {
          router.refresh();
        }
      } else {
        toast({ title: "Action failed", description: result.error, variant: "danger" });
      }
    });
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex items-center gap-3">
        <h1 className="text-h1">{version.name}</h1>
        <Badge variant={version.isActive ? "success" : "neutral"}>{version.isActive ? "Active" : "Draft"}</Badge>
        <span className="text-small text-neutral-500">version {versionNumber}</span>
      </div>
      <p className="text-small capitalize text-neutral-500">Module: {version.module}</p>

      <CriteriaBuilder
        entries={criteria}
        onChange={(next) => {
          setCriteria(next);
          runAction(
            () => updateTemplateMeta(version.id, { criteria: criteriaEntriesToObject(next) }),
            "Criteria saved",
          );
        }}
      />

      <TemplateItemsEditor
        items={items}
        onChange={(next) => {
          setItems(next);
        }}
      />

      <Button
        size="sm"
        variant="outline"
        disabled={isPending}
        onClick={() =>
          runAction(
            () =>
              updateTemplateItems(
                version.id,
                items.filter((item) => item.label.trim()).map((item, index) => ({ ...item, sortOrder: index })),
              ),
            "Items saved",
          )
        }
        className="self-start"
      >
        Save items
      </Button>

      <ChecklistTemplatePreview items={items} />

      <div className="flex flex-wrap gap-2 border-t border-border pt-4">
        {!version.isActive && (
          <Button disabled={isPending} onClick={() => runAction(() => activateTemplate(version.id), "Activated")}>
            Activate this version
          </Button>
        )}
        {version.isActive && (
          <Button
            variant="outline"
            disabled={isPending}
            onClick={() => runAction(() => deactivateTemplate(version.id), "Deactivated")}
          >
            Deactivate
          </Button>
        )}
        <Button
          variant="outline"
          disabled={isPending}
          onClick={() => runAction(() => cloneTemplateAsNewVersion(version.id), "New draft version created")}
        >
          Edit as new version
        </Button>
      </div>
    </div>
  );
}
