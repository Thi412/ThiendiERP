"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { SettingsActionResult } from "./actions";

/**
 * Role/Permission matrix editing — SRS-024 §6, the literal implementation
 * of SRS-003's own architectural note: "store permissions in the
 * database... adding a new role or changing a permission does not require
 * a code deployment." Every permission check across the whole codebase
 * (`core.current_role_has_permission()`) reads core.role_permissions
 * directly — toggling a checkbox here takes effect immediately, with no
 * deploy, exactly as designed.
 */

export interface RoleInfo {
  id: string;
  name: string;
  displayName: string;
  isAiActor: boolean;
}

export interface PermissionInfo {
  id: string;
  code: string;
  module: string;
  description: string | null;
}

export interface RolesMatrix {
  roles: RoleInfo[];
  permissions: PermissionInfo[];
  /** Set of "roleId:permissionId" strings — O(1) lookup for whether a role currently holds a permission. */
  grants: Set<string>;
}

export async function getRolesMatrix(): Promise<RolesMatrix> {
  const supabase = await createClient();

  const [{ data: roles, error: rolesError }, { data: permissions, error: permissionsError }, { data: rolePermissions, error: rpError }] =
    await Promise.all([
      supabase.from("roles").select("id, name, display_name, is_ai_actor").order("display_name"),
      supabase.from("permissions").select("id, code, module, description").order("code"),
      supabase.from("role_permissions").select("role_id, permission_id"),
    ]);

  if (rolesError) throw new Error(`Failed to load roles: ${rolesError.message}`);
  if (permissionsError) throw new Error(`Failed to load permissions: ${permissionsError.message}`);
  if (rpError) throw new Error(`Failed to load role_permissions: ${rpError.message}`);

  return {
    roles: (roles ?? []).map((r) => ({ id: r.id, name: r.name, displayName: r.display_name, isAiActor: r.is_ai_actor })),
    permissions: (permissions ?? []).map((p) => ({ id: p.id, code: p.code, module: p.module, description: p.description })),
    grants: new Set((rolePermissions ?? []).map((rp) => `${rp.role_id}:${rp.permission_id}`)),
  };
}

/**
 * Toggling a checkbox calls this with the intended end-state (`grant`).
 * Delegates entirely to the RLS INSERT/DELETE policies added in migration
 * 039 (`role_permissions_insert`/`role_permissions_delete`, both gated on
 * `core.roles.manage`) — no separate permission check needed here.
 */
export async function toggleRolePermission(
  roleId: string,
  permissionId: string,
  grant: boolean,
): Promise<SettingsActionResult> {
  const supabase = await createClient();

  if (grant) {
    const { error } = await supabase.from("role_permissions").insert({ role_id: roleId, permission_id: permissionId });

    if (error) {
      return { success: false, error: "Could not grant this permission. You may not have permission to edit roles." };
    }
  } else {
    const { error } = await supabase
      .from("role_permissions")
      .delete()
      .eq("role_id", roleId)
      .eq("permission_id", permissionId);

    if (error) {
      return { success: false, error: "Could not revoke this permission. You may not have permission to edit roles." };
    }
  }

  revalidatePath("/settings/roles");
  return { success: true };
}
