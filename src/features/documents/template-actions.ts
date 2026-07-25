"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireCurrentUserContext } from "@/lib/auth/current-user-context";
import { CreateTemplateSchema, type CreateTemplateInput } from "./templates";

export interface TemplateActionResult {
  success: boolean;
  error?: string;
  templateId?: string;
}

const TEMPLATES_PATH = "/settings/checklist-templates";

export async function createTemplateDraft(input: CreateTemplateInput): Promise<TemplateActionResult> {
  const parsed = CreateTemplateSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const context = await requireCurrentUserContext();
  const supabase = await createClient();

  const { data: template, error } = await supabase
    .schema("documents")
    .from("checklist_templates")
    .insert({
      company_id: context.companyId,
      module: parsed.data.module,
      name: parsed.data.name,
      description: parsed.data.description || null,
      criteria: parsed.data.criteria,
      is_active: false,
    })
    .select("id")
    .single();

  if (error || !template) {
    return { success: false, error: "Could not create this template. You may not have permission." };
  }

  const { error: itemsError } = await supabase
    .schema("documents")
    .from("checklist_template_items")
    .insert(
      parsed.data.items.map((item, index) => ({
        template_id: template.id,
        label: item.label,
        description: item.description || null,
        document_type: item.documentType || null,
        is_required: item.isRequired,
        sort_order: item.sortOrder ?? index,
        due_in_days: item.dueInDays,
      })),
    );

  if (itemsError) {
    return { success: false, error: "Template created, but its line items failed to save." };
  }

  revalidatePath(TEMPLATES_PATH);
  return { success: true, templateId: template.id as string };
}

export async function updateTemplateItems(
  templateId: string,
  items: CreateTemplateInput["items"],
): Promise<TemplateActionResult> {
  const supabase = await createClient();

  const { error: deleteError } = await supabase
    .schema("documents")
    .from("checklist_template_items")
    .delete()
    .eq("template_id", templateId);

  if (deleteError) {
    return { success: false, error: "Could not update items. You may not have permission." };
  }

  const { error: insertError } = await supabase
    .schema("documents")
    .from("checklist_template_items")
    .insert(
      items.map((item, index) => ({
        template_id: templateId,
        label: item.label,
        description: item.description || null,
        document_type: item.documentType || null,
        is_required: item.isRequired,
        sort_order: item.sortOrder ?? index,
        due_in_days: item.dueInDays,
      })),
    );

  if (insertError) {
    return { success: false, error: "Could not save the updated items." };
  }

  revalidatePath(`${TEMPLATES_PATH}/${templateId}`);
  return { success: true };
}

export async function updateTemplateMeta(
  templateId: string,
  fields: { name?: string; description?: string; criteria?: Record<string, string> },
): Promise<TemplateActionResult> {
  const supabase = await createClient();

  const { error } = await supabase
    .schema("documents")
    .from("checklist_templates")
    .update({
      ...(fields.name !== undefined ? { name: fields.name } : {}),
      ...(fields.description !== undefined ? { description: fields.description || null } : {}),
      ...(fields.criteria !== undefined ? { criteria: fields.criteria } : {}),
    })
    .eq("id", templateId);

  if (error) {
    return { success: false, error: "Could not update the template. You may not have permission." };
  }

  revalidatePath(`${TEMPLATES_PATH}/${templateId}`);
  revalidatePath(TEMPLATES_PATH);
  return { success: true };
}

export async function cloneTemplateAsNewVersion(sourceTemplateId: string): Promise<TemplateActionResult> {
  const supabase = await createClient();

  const { data: newId, error } = await supabase
    .schema("documents")
    .rpc("clone_checklist_template", { p_source_template_id: sourceTemplateId, p_new_name: null });

  if (error || !newId) {
    return { success: false, error: error?.message ?? "Could not clone this template." };
  }

  revalidatePath(TEMPLATES_PATH);
  return { success: true, templateId: newId };
}

export async function activateTemplate(templateId: string): Promise<TemplateActionResult> {
  const supabase = await createClient();

  const { error } = await supabase
    .schema("documents")
    .rpc("activate_checklist_template", { p_template_id: templateId });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(TEMPLATES_PATH);
  revalidatePath(`${TEMPLATES_PATH}/${templateId}`);
  return { success: true };
}

export async function deactivateTemplate(templateId: string): Promise<TemplateActionResult> {
  const supabase = await createClient();

  const { error } = await supabase
    .schema("documents")
    .from("checklist_templates")
    .update({ is_active: false })
    .eq("id", templateId);

  if (error) {
    return { success: false, error: "Could not deactivate this template. You may not have permission." };
  }

  revalidatePath(TEMPLATES_PATH);
  revalidatePath(`${TEMPLATES_PATH}/${templateId}`);
  return { success: true };
}
