"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireCurrentUserContext } from "@/lib/auth/current-user-context";
import { CreateBranchSchema } from "./branches";
import type { SettingsActionResult } from "./actions";

/**
 * Both actions rely entirely on the RLS policies added in migration 039
 * (`branches_insert`/`branches_update`/`companies_update`, all gated on
 * `core.branches.manage`) — no separate permission check needed here,
 * same reasoning as every other thin Server Action in this codebase.
 */

export async function createBranch(
  _prevState: SettingsActionResult | null,
  formData: FormData,
): Promise<SettingsActionResult> {
  const parsed = CreateBranchSchema.safeParse({
    name: formData.get("name"),
    code: formData.get("code"),
    country: formData.get("country"),
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const context = await requireCurrentUserContext();
  const supabase = await createClient();

  const { error } = await supabase.from("branches").insert({
    company_id: context.companyId,
    name: parsed.data.name,
    code: parsed.data.code || null,
    country: parsed.data.country || null,
    status: "active",
  });

  if (error) {
    return { success: false, error: "Could not create this Branch. You may not have permission." };
  }

  revalidatePath("/settings/branches");
  return { success: true };
}

export async function updateCompanyInfo(
  _prevState: SettingsActionResult | null,
  formData: FormData,
): Promise<SettingsActionResult> {
  const context = await requireCurrentUserContext();
  const supabase = await createClient();

  const { error } = await supabase
    .from("companies")
    .update({
      phone: (formData.get("phone") as string) || null,
      email: (formData.get("email") as string) || null,
      website: (formData.get("website") as string) || null,
      address: (formData.get("address") as string) || null,
    })
    .eq("id", context.companyId);

  if (error) {
    return { success: false, error: "Could not update Company info. You may not have permission." };
  }

  revalidatePath("/settings/branches");
  return { success: true };
}
