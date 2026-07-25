import { createClient } from "@/lib/supabase/server";
import { getCurrentUserContext, requireCurrentUserContext } from "./current-user-context";

/**
 * Permission Guard — Phase 1 Workstream C.
 *
 * SRS-003 §3 defines six permission types (View, Create, Update, Delete,
 * Export, Approve) expressed as permission codes (e.g. "core.users.manage")
 * stored in core.role_permissions — never hard-coded role-name checks in
 * application code, per SRS-003's own architectural note and
 * CODING_STANDARDS.md §11.
 *
 * This mirrors, in TypeScript, the same core.current_role_has_permission()
 * SQL function every RLS policy already uses (migration 005) — so a
 * permission check in a Server Action/page and a permission check inside an
 * RLS policy are always asking the exact same question, never two
 * independently-drifting definitions of "is this allowed."
 */

export async function getCurrentUserPermissions(): Promise<string[]> {
  const context = await getCurrentUserContext();

  if (!context || !context.roleId) {
    return [];
  }

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("role_permissions")
    .select("permissions(code)")
    .eq("role_id", context.roleId);

  if (error) {
    throw new Error(`Failed to load permissions: ${error.message}`);
  }

  return (data ?? [])
    .map((row) => (row.permissions as unknown as { code: string } | null)?.code)
    .filter((code): code is string => Boolean(code));
}

export async function hasPermission(permissionCode: string): Promise<boolean> {
  const permissions = await getCurrentUserPermissions();
  return permissions.includes(permissionCode);
}

/**
 * Guard for Server Actions / Route Handlers that must not proceed without a
 * specific permission. Throws rather than silently no-op'ing — the caller
 * decides how to present that (a 403 response, an error boundary, etc.).
 * This is a SECOND line of defense: the RLS policy underneath still applies
 * regardless (defense in depth, PROJECT_DOCUMENTATION.md §9 Layer 3) — this
 * check exists so the UI can fail fast with a clear message instead of a
 * confusing "0 rows updated" from RLS silently doing its job.
 */
export async function requirePermission(permissionCode: string): Promise<void> {
  await requireCurrentUserContext();

  const allowed = await hasPermission(permissionCode);

  if (!allowed) {
    throw new Error(`Missing required permission: ${permissionCode}`);
  }
}
