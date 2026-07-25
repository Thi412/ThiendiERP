import { notFound } from "next/navigation";
import Link from "next/link";
import { getTemplateFamilies, getTemplateWithItems } from "@/features/documents/template-queries";
import { hasPermission } from "@/lib/auth/permissions";
import { EmptyState } from "@/components/ui/empty-state";
import { TemplateDetailPanel } from "@/components/settings/template-detail-panel";

export default async function ChecklistTemplateDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const canManage = await hasPermission("documents.checklist.manage_templates");

  if (!canManage) {
    return <EmptyState title="No access" description="You do not have documents.checklist.manage_templates." />;
  }

  const result = await getTemplateWithItems(id);

  if (!result) {
    notFound();
  }

  const { version, items } = result;

  const families = await getTemplateFamilies(version.module);
  const family = families.find((f) => f.name === version.name);
  const versionNumber = family?.versions.find((v) => v.id === id)?.versionNumber ?? 1;

  return (
    <div className="flex flex-col gap-6">
      <TemplateDetailPanel version={version} initialItems={items} versionNumber={versionNumber} />
      <Link href="/settings/checklist-templates" className="text-small text-primary underline">
        ← Back to Templates
      </Link>
    </div>
  );
}
