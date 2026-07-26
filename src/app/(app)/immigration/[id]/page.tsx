import { notFound } from "next/navigation";
import Link from "next/link";
import { getCase } from "@/features/immigration/queries";
import { getAssignableUsers } from "@/features/crm/queries";
import { getActivitiesForOwner } from "@/features/activities/queries";
import { getChecklistForOwner } from "@/features/documents/queries";
import { getTimeline } from "@/features/timeline/queries";
import { CASE_STATUS_LABEL, CASE_STATUS_BADGE_VARIANT } from "@/features/immigration/types";
import { hasPermission } from "@/lib/auth/permissions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CaseStatusControl } from "@/components/immigration/case-status-control";
import { ActivitiesSection } from "@/components/activities/activities-section";
import { ChecklistCard } from "@/components/documents/checklist-card";
import { TimelineSection } from "@/components/timeline/timeline-section";

/**
 * Case Detail — CRM Core phase, Milestone 9. Mirrors Student Detail's
 * exact shape (Milestone 8) — the fourth module (Lead, Opportunity,
 * Student, now Immigration Case) proving the Checklist/Activities/
 * Timeline engines generalize with zero engine-level changes.
 */
export default async function CaseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const immigrationCase = await getCase(id);

  if (!immigrationCase) {
    notFound();
  }

  const [canManageStatus, activities, checklist, timelinePage, assignableUsers] = await Promise.all([
    hasPermission("immigration.case.manage_status"),
    getActivitiesForOwner("immigration_case", id),
    getChecklistForOwner("immigration_case", id),
    getTimeline("immigration_case", id),
    getAssignableUsers(),
  ]);

  const actorNames = Object.fromEntries(assignableUsers.map((u) => [u.id, u.fullName ?? u.email]));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/immigration" className="text-small text-primary hover:underline">
          ← Back to Cases
        </Link>
        <div className="mt-2 flex items-center gap-3">
          <h1 className="text-h1">{immigrationCase.applicantName}</h1>
          <Badge variant={CASE_STATUS_BADGE_VARIANT[immigrationCase.status]}>
            {CASE_STATUS_LABEL[immigrationCase.status]}
          </Badge>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Overview</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <div>
              <p className="text-caption text-neutral-500">Case number</p>
              <p className="font-mono font-medium">{immigrationCase.caseNumber}</p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">Email</p>
              <p className="font-medium">{immigrationCase.applicantEmail ?? "—"}</p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">Phone</p>
              <p className="font-medium">{immigrationCase.applicantPhone ?? "—"}</p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">Opened</p>
              <p className="font-medium">{new Date(immigrationCase.createdAt).toLocaleDateString()}</p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">Linked Opportunity</p>
              <Link
                href={`/crm/opportunities/${immigrationCase.opportunityId}`}
                className="font-medium text-primary hover:underline"
              >
                View Opportunity
              </Link>
            </div>
          </div>

          {canManageStatus && (
            <div className="border-t border-border pt-4">
              <CaseStatusControl immigrationCase={immigrationCase} />
            </div>
          )}
        </CardContent>
      </Card>

      {checklist && <ChecklistCard instance={checklist} revalidatePathTarget={`/immigration/${id}`} />}

      <ActivitiesSection
        ownerType="immigration_case"
        ownerId={id}
        activities={activities}
        revalidatePathTarget={`/immigration/${id}`}
      />

      <TimelineSection
        aggregateType="immigration_case"
        aggregateId={id}
        initialEntries={timelinePage.entries}
        initialCursor={timelinePage.nextCursor}
        actorNames={actorNames}
      />
    </div>
  );
}
