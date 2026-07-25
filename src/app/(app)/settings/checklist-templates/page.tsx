import Link from "next/link";
import { getTemplateFamilies } from "@/features/documents/template-queries";
import { hasPermission } from "@/lib/auth/permissions";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";

/**
 * Checklist Templates — SRS-026's "dynamic configuration without code
 * changes" requirement, with a real screen this round. Grouped by family
 * (same module + name); each family shows every version, oldest first,
 * with the currently Active one badged.
 */
export default async function ChecklistTemplatesPage() {
  const canManage = await hasPermission("documents.checklist.manage_templates");

  if (!canManage) {
    return <EmptyState title="No access" description="You do not have documents.checklist.manage_templates." />;
  }

  const families = await getTemplateFamilies();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-h1">Checklist Templates</h1>
          <p className="mt-1 text-body text-neutral-700">
            Country/program-specific document checklists (SRS-026). Each row below is a family —
            every version ever created for that name, oldest first.
          </p>
        </div>
        <Link href="/settings/checklist-templates/new" className={buttonVariants({ variant: "primary" })}>
          New Template
        </Link>
      </div>

      {families.length === 0 ? (
        <EmptyState
          title="No templates yet"
          description="Create your first Checklist Template to start auto-generating checklists."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {families.map((family) => (
            <div key={`${family.module}:${family.name}`} className="rounded-lg border border-border p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-medium">{family.name}</span>
                <Badge variant="neutral" className="capitalize">
                  {family.module}
                </Badge>
              </div>
              <div className="flex flex-col gap-1">
                {family.versions.map((version) => (
                  <Link
                    key={version.id}
                    href={`/settings/checklist-templates/${version.id}`}
                    className="flex items-center justify-between rounded-md px-2 py-1 text-small hover:bg-neutral-50"
                  >
                    <span>
                      v{version.versionNumber} — {new Date(version.createdAt).toLocaleDateString()}
                    </span>
                    <Badge variant={version.isActive ? "success" : "neutral"}>
                      {version.isActive ? "Active" : "Draft"}
                    </Badge>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
