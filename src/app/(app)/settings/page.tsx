import Link from "next/link";
import { getAdminUsers } from "@/features/settings/queries";
import { hasPermission } from "@/lib/auth/permissions";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/**
 * Settings — Users (Workstream I, first slice). Per SRS-024 §6: "this is
 * where SRS-003's role/permission matrix is actually edited at runtime...
 * adding a new role or changing a permission does not require a code
 * deployment." This screen covers the user-facing half of that (assigning
 * an existing role/branch to a person); editing the role/permission matrix
 * itself remains future work.
 */
export default async function SettingsPage() {
  const canManage = await hasPermission("core.users.manage");

  if (!canManage) {
    return (
      <EmptyState
        title="No access"
        description="You do not have core.users.manage. Ask a Branch Manager, HR, CEO, or Super Admin for access."
      />
    );
  }

  const users = await getAdminUsers();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-h1">Users</h1>
        <p className="mt-1 text-body text-neutral-700">
          Assign a role and branch to every user before they can see anything beyond their own profile.
        </p>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Email</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Branch</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((user) => (
            <TableRow key={user.id}>
              <TableCell>
                <Link href={`/settings/users/${user.id}`} className="font-medium text-primary hover:underline">
                  {user.email}
                </Link>
              </TableCell>
              <TableCell>{user.roleName ?? <span className="text-neutral-500">Unassigned</span>}</TableCell>
              <TableCell>{user.branchName ?? <span className="text-neutral-500">Unassigned</span>}</TableCell>
              <TableCell>
                <Badge variant={user.status === "active" ? "success" : "neutral"}>{user.status}</Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
