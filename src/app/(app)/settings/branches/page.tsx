import { getBranches, getCompany } from "@/features/settings/branches";
import { hasPermission } from "@/lib/auth/permissions";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { CreateBranchForm } from "@/components/settings/create-branch-form";

export default async function BranchesPage() {
  const canManage = await hasPermission("core.branches.manage");

  if (!canManage) {
    return (
      <EmptyState
        title="No access"
        description="You do not have core.branches.manage. Ask a CEO or Super Admin for access."
      />
    );
  }

  const [company, branches] = await Promise.all([getCompany(), getBranches()]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-h1">Branches</h1>
        {company && <p className="mt-1 text-body text-neutral-700">{company.name}</p>}
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Code</TableHead>
            <TableHead>Country</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {branches.map((branch) => (
            <TableRow key={branch.id}>
              <TableCell className="font-medium">{branch.name}</TableCell>
              <TableCell>{branch.code ?? "—"}</TableCell>
              <TableCell>{branch.country ?? "—"}</TableCell>
              <TableCell>
                <Badge variant={branch.status === "active" ? "success" : "neutral"}>{branch.status}</Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <div className="rounded-lg border border-border p-4">
        <h2 className="mb-3 text-h4 font-semibold">Add a branch</h2>
        <CreateBranchForm />
      </div>
    </div>
  );
}
