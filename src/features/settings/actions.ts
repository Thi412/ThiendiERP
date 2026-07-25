"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/permissions";
import { AssignUserRoleSchema } from "./schemas";

export interface SettingsActionResult {
  success: boolean;
  error?: string;
}

/**
 * The UI this codebase's README previously described as "not built yet —
 * assign via the SQL editor." Delegates entirely to core.assign_user_role()
 * (migration 010): this action's only job is validating input, checking
 * the caller holds core.users.manage (a SECOND gate on top of the RLS
 * policy the function itself runs under — defense in depth,
 * PROJECT_DOCUMENTATION.md §9 Layer 3), and calling it.
 */
export async function assignUserRole(
  _prevState: SettingsActionResult | null,
  formData: FormData,
): Promise<SettingsActionResult> {
  const parsed = AssignUserRoleSchema.safeParse({
    userId: formData.get("userId"),
    roleId: formData.get("roleId"),
    branchId: formData.get("branchId"),
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  try {
    // Fails fast with a clear message if the caller lacks the permission,
    // rather than letting them discover it via a confusing silent RLS no-op.
    await requirePermission("core.users.manage");
  } catch {
    return { success: false, error: "You do not have permission to manage users." };
  }

  const supabase = await createClient();

  const { error } = await supabase.rpc("assign_user_role", {
    p_target_user_id: parsed.data.userId,
    p_role_id: parsed.data.roleId,
    p_branch_id: parsed.data.branchId,
  });

  if (error) {
    // core.assign_user_role() (migration 010) raises deliberately
    // user-appropriate exception text, safe to surface as-is — same
    // reasoning as features/crm/actions.ts's qualifyLead().
    return { success: false, error: error.message };
  }

  revalidatePath("/settings");
  revalidatePath(`/settings/users/${parsed.data.userId}`);
  return { success: true };
}
