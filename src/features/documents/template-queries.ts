import { createClient } from "@/lib/supabase/server";
import type { ChecklistModule, TemplateFamily, TemplateItemDraft, TemplateVersion } from "./templates";

/** Every template, grouped into families (same company/module/name) with computed version numbers. */
export async function getTemplateFamilies(module?: ChecklistModule): Promise<TemplateFamily[]> {
  const supabase = await createClient();

  let query = supabase
    .schema("documents")
    .from("checklist_templates")
    .select("id, module, name, description, criteria, is_active, created_at")
    .is("deleted_at", null)
    .order("name")
    .order("created_at");

  if (module) {
    query = query.eq("module", module);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Failed to load templates: ${error.message}`);
  }

  const families = new Map<string, TemplateFamily>();

  for (const row of data ?? []) {
    const familyKey = `${row.module}:${row.name}`;
    const family = families.get(familyKey) ?? { name: row.name, module: row.module, versions: [] };

    const version: TemplateVersion = {
      id: row.id,
      name: row.name,
      module: row.module,
      description: row.description,
      criteria: (row.criteria ?? {}) as Record<string, string>,
      isActive: row.is_active,
      versionNumber: family.versions.length + 1,
      createdAt: row.created_at,
    };

    family.versions.push(version);
    families.set(familyKey, family);
  }

  return Array.from(families.values());
}

export async function getTemplateWithItems(
  templateId: string,
): Promise<{ version: TemplateVersion; items: TemplateItemDraft[] } | null> {
  const supabase = await createClient();

  const { data: template, error } = await supabase
    .schema("documents")
    .from("checklist_templates")
    .select("id, module, name, description, criteria, is_active, created_at")
    .eq("id", templateId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load template: ${error.message}`);
  }

  if (!template) {
    return null;
  }

  const { data: items, error: itemsError } = await supabase
    .schema("documents")
    .from("checklist_template_items")
    .select("id, label, description, document_type, is_required, sort_order, due_in_days")
    .eq("template_id", templateId)
    .order("sort_order");

  if (itemsError) {
    throw new Error(`Failed to load template items: ${itemsError.message}`);
  }

  const version: TemplateVersion = {
    id: template.id,
    name: template.name,
    module: template.module,
    description: template.description,
    criteria: (template.criteria ?? {}) as Record<string, string>,
    isActive: template.is_active,
    versionNumber: 0,
    createdAt: template.created_at,
  };

  const mappedItems: TemplateItemDraft[] = (items ?? []).map((item) => ({
    id: item.id,
    label: item.label,
    description: item.description ?? "",
    documentType: item.document_type ?? "",
    isRequired: item.is_required,
    sortOrder: item.sort_order,
    dueInDays: item.due_in_days,
  }));

  return { version, items: mappedItems };
}
