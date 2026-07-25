import type { ReactNode } from "react";
import { hasPermission } from "@/lib/auth/permissions";

interface PermissionGuardProps {
  permission: string;
  children: ReactNode;
  /** Rendered instead of children when the permission is missing. Defaults to nothing. */
  fallback?: ReactNode;
}

/**
 * Server Component permission gate — Phase 1 Workstream C.
 *
 * Usage:
 *   <PermissionGuard permission="core.users.manage">
 *     <AssignRoleButton />
 *   </PermissionGuard>
 *
 * This is a UI convenience only. Hiding a button here does not, by itself,
 * secure anything — the Server Action the button would call must ALSO call
 * requirePermission() (lib/auth/permissions.ts) itself, and the underlying
 * table's RLS policy is the real enforcement point regardless of either.
 * "Never rely on frontend permission checks alone" — SECURITY_GUIDELINES.md §3.
 */
export async function PermissionGuard({ permission, children, fallback = null }: PermissionGuardProps) {
  const allowed = await hasPermission(permission);
  return allowed ? <>{children}</> : <>{fallback}</>;
}
