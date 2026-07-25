"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { RolesMatrix } from "@/features/settings/roles-matrix";
import { toggleRolePermission } from "@/features/settings/roles-matrix";
import { useToast } from "@/components/ui/toast";

/**
 * Role/Permission matrix — SRS-024 §6. One checkbox per (role, permission)
 * pair, grouped by module for readability. Every toggle is a real INSERT/
 * DELETE against core.role_permissions (migration 039's RLS policies) —
 * there is no "draft, then save" step; each checkbox takes effect
 * immediately, matching how every permission check elsewhere in the
 * codebase reads this table live, with no caching layer to invalidate.
 */
export function RolePermissionMatrix({ matrix }: { matrix: RolesMatrix }) {
  const [isPending, startTransition] = useTransition();
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const { toast } = useToast();
  const router = useRouter();

  const permissionsByModule = new Map<string, typeof matrix.permissions>();
  for (const permission of matrix.permissions) {
    const list = permissionsByModule.get(permission.module) ?? [];
    list.push(permission);
    permissionsByModule.set(permission.module, list);
  }

  function handleToggle(roleId: string, permissionId: string, currentlyGranted: boolean) {
    const key = `${roleId}:${permissionId}`;
    setPendingKey(key);

    startTransition(async () => {
      const result = await toggleRolePermission(roleId, permissionId, !currentlyGranted);

      if (!result.success) {
        toast({ title: "Could not update", description: result.error, variant: "danger" });
      }

      setPendingKey(null);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-6 overflow-x-auto">
      {Array.from(permissionsByModule.entries()).map(([module, permissions]) => (
        <div key={module}>
          <h3 className="mb-2 text-h4 font-semibold capitalize">{module}</h3>
          <table className="w-full border-collapse text-small">
            <thead>
              <tr>
                <th className="border-b border-border p-2 text-left">Permission</th>
                {matrix.roles.map((role) => (
                  <th key={role.id} className="border-b border-border p-2 text-center text-caption">
                    {role.displayName}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {permissions.map((permission) => (
                <tr key={permission.id}>
                  <td className="border-b border-border p-2 font-mono text-caption">{permission.code}</td>
                  {matrix.roles.map((role) => {
                    const key = `${role.id}:${permission.id}`;
                    const granted = matrix.grants.has(key);
                    const isThisPending = isPending && pendingKey === key;

                    return (
                      <td key={role.id} className="border-b border-border p-2 text-center">
                        <input
                          type="checkbox"
                          checked={granted}
                          disabled={isThisPending}
                          onChange={() => handleToggle(role.id, permission.id, granted)}
                          className="h-4 w-4 accent-primary"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
