import { z } from "zod";

/**
 * Template Management (SRS-026's "dynamic configuration" requirement,
 * getting a real UI). "Versioning" is computed, not stored — a template
 * FAMILY is every row sharing (company_id, module, name); the Nth-oldest
 * row in a family is version N. No new columns, no new tables — see
 * migration 051's header comment for the full reasoning.
 */

export type ChecklistModule = "education" | "immigration" | "hr" | "finance" | "partnership";

export interface TemplateItemDraft {
  id?: string;
  label: string;
  description: string;
  documentType: string;
  isRequired: boolean;
  sortOrder: number;
  dueInDays: number | null;
}

export interface TemplateVersion {
  id: string;
  name: string;
  module: ChecklistModule;
  description: string | null;
  criteria: Record<string, string>;
  isActive: boolean;
  versionNumber: number;
  createdAt: string;
}

export interface TemplateFamily {
  name: string;
  module: ChecklistModule;
  versions: TemplateVersion[];
}

export const CriteriaEntrySchema = z.object({
  key: z.string().min(1),
  value: z.string().min(1),
});

export const CreateTemplateSchema = z.object({
  module: z.enum(["education", "immigration", "hr", "finance", "partnership"]),
  name: z.string().min(2, "Enter a template name."),
  description: z.string().optional(),
  criteria: z.record(z.string(), z.string()).default({}),
  items: z
    .array(
      z.object({
        label: z.string().min(1, "Enter a label for every line item."),
        description: z.string().optional(),
        documentType: z.string().optional(),
        isRequired: z.boolean().default(true),
        sortOrder: z.number().default(0),
        dueInDays: z.number().nullable().default(null),
      }),
    )
    .min(1, "Add at least one checklist item."),
});

export type CreateTemplateInput = z.infer<typeof CreateTemplateSchema>;
