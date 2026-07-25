import { notFound } from "next/navigation";
import Link from "next/link";
import { getAdminUser, getBranchOptions, getRoleOptions } from "@/features/settings/queries";
import { hasPermission } from "@/lib/auth/permissions";
import { EmptyState } from "@/components/ui/empty-state";
import { AssignRoleForm } from "@/components/settings/assign-role-form";

export default async function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const canManage = await hasPermission("core.users.manage");

  if (!canManage) {
    return (
      <EmptyState
        title="No access"
        description="You do not have core.users.manage. Ask a Branch Manager, HR, CEO, or Super Admin for access."
      />
    );
  }

  const [user, roles, branches] = await Promise.all([
    getAdminUser(id),
    getRoleOptions(),
    getBranchOptions(),
  ]);

  if (!user) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-h1">{user.email}</h1>
        <p className="mt-1 text-small text-neutral-500">
          Current: {user.roleName ?? "no role"} · {user.branchName ?? "no branch"}
        </p>
      </div>

      <AssignRoleForm
        userId={user.id}
        currentRoleId={user.roleId}
        currentBranchId={user.branchId}
        roles={roles}
        branches={branches}
      />

      <Link href="/settings" className="text-small text-primary underline">
        ← Back to Users
      </Link>
    </div>
  );
}
