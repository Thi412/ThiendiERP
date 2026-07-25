import { getRolesMatrix } from "@/features/settings/roles-matrix";
import { hasPermission } from "@/lib/auth/permissions";
import { EmptyState } from "@/components/ui/empty-state";
import { RolePermissionMatrix } from "@/components/settings/role-permission-matrix";

/**
 * Role/Permission editing — SRS-024 §6. The literal implementation of
 * SRS-003's architectural note: adding a permission to a role never
 * requires a code deployment.
 */
export default async function RolesPage() {
  const canManage = await hasPermission("core.roles.manage");

  if (!canManage) {
    return (
      <EmptyState
        title="No access"
        description="You do not have core.roles.manage. Ask a CEO or Super Admin for access."
      />
    );
  }

  const matrix = await getRolesMatrix();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-h1">Roles &amp; Permissions</h1>
        <p className="mt-1 text-body text-neutral-700">
          Toggle a checkbox to grant or revoke a permission. Takes effect immediately — every
          permission check in the app reads this table live.
        </p>
      </div>

      <RolePermissionMatrix matrix={matrix} />
    </div>
  );
}
