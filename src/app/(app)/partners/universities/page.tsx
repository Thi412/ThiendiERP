import Link from "next/link";
import { getUniversities } from "@/features/partners/queries";
import { hasPermission } from "@/lib/auth/permissions";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CreateUniversityForm } from "@/components/partners/create-university-form";

/**
 * University List — CRM Core continuation, Milestone 11. Same
 * `partners.university.view` gate as Partners itself (RBAC navigation
 * audit) + hides Create form without `partners.university.create`.
 */
export default async function UniversitiesPage() {
  const canView = await hasPermission("partners.university.view");
  if (!canView) {
    return (
      <EmptyState
        title="No access"
        description="You do not have partners.university.view. Ask a Branch Manager, HR, CEO, or Super Admin for access."
      />
    );
  }

  const [universities, canCreate] = await Promise.all([
    getUniversities(),
    hasPermission("partners.university.create"),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/partners" className="text-small text-primary hover:underline">
          ← Back to Partners
        </Link>
        <h1 className="mt-2 text-h1">Universities</h1>
        <p className="mt-1 text-body text-neutral-700">Partner institutions Students can be placed with.</p>
      </div>

      {canCreate && <CreateUniversityForm />}

      {universities.length === 0 ? (
        <EmptyState title="No Universities yet" description="Create your first University to get started." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Country</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {universities.map((u) => (
              <TableRow key={u.id}>
                <TableCell>
                  <Link href={`/partners/universities/${u.id}`} className="font-medium text-primary hover:underline">
                    {u.name}
                  </Link>
                </TableCell>
                <TableCell>{u.country ?? "—"}</TableCell>
                <TableCell>
                  <Badge variant={u.status === "active" ? "success" : "neutral"}>{u.status}</Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
