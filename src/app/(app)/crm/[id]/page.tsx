import { notFound } from "next/navigation";
import Link from "next/link";
import { getLead, getOpportunityForLead, getAssignableUsers, getLeadActivityHistory } from "@/features/crm/queries";
import { getActivitiesForOwner } from "@/features/activities/queries";
import { LEAD_STATUS_LABEL, LEAD_STATUS_BADGE_VARIANT } from "@/features/crm/types";
import { hasPermission } from "@/lib/auth/permissions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { QualifyLeadButton } from "@/components/crm/qualify-lead-button";
import { LeadReassignForm } from "@/components/crm/lead-reassign-form";
import { LeadTagsEditor, LeadFollowUpEditor } from "@/components/crm/lead-meta-editors";
import { LeadActivityTimeline } from "@/components/crm/lead-activity-timeline";
import { ActivitiesSection } from "@/components/activities/activities-section";

/**
 * Lead Detail — SRS-009 (amended). Completed this round (CRM Core phase,
 * Milestone 2): assigned consultant + reassignment, Tags, Next follow-up,
 * and an Activity history read from core.domain_events. The AI Copilot
 * Panel remains a structural stub (unchanged this milestone, per its own
 * explicit scope) — the layout shell already renders it globally
 * (components/layout/ai-copilot-panel.tsx), nothing added here.
 */
export default async function LeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const lead = await getLead(id);

  if (!lead) {
    notFound();
  }

  const [opportunity, canReassign, activityEvents, activities] = await Promise.all([
    getOpportunityForLead(id),
    hasPermission("crm.lead.reassign"),
    getLeadActivityHistory(id),
    getActivitiesForOwner("lead", id),
  ]);

  const assignableUsers = canReassign ? await getAssignableUsers() : [];
  const assignedUser = assignableUsers.find((u) => u.id === lead.assignedTo);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-h1">{lead.fullName}</h1>
          <p className="mt-1 text-small text-neutral-500">
            Lead source: <span className="capitalize">{lead.source.replace("_", " ")}</span>
          </p>
        </div>
        <Badge variant={LEAD_STATUS_BADGE_VARIANT[lead.status]}>{LEAD_STATUS_LABEL[lead.status]}</Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Contact Info</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-small">
            <dt className="text-neutral-500">Phone</dt>
            <dd>{lead.phone ?? "—"}</dd>
            <dt className="text-neutral-500">Email</dt>
            <dd>{lead.email ?? "—"}</dd>
            <dt className="text-neutral-500">Notes</dt>
            <dd>{lead.notes ?? "—"}</dd>
            <dt className="text-neutral-500">Assigned to</dt>
            <dd>{assignedUser?.fullName ?? assignedUser?.email ?? (lead.assignedTo ? "—" : "Unassigned")}</dd>
          </dl>

          {canReassign && (
            <LeadReassignForm leadId={lead.id} currentAssignedTo={lead.assignedTo} users={assignableUsers} />
          )}

          <LeadTagsEditor leadId={lead.id} tags={lead.tags} />
          <LeadFollowUpEditor leadId={lead.id} nextFollowUpAt={lead.nextFollowUpAt} />
        </CardContent>
      </Card>

      {opportunity ? (
        <Card className="border-success/30 bg-success/5">
          <CardHeader>
            <CardTitle>Opportunity</CardTitle>
            <Badge variant="success">{opportunity.status}</Badge>
          </CardHeader>
          <CardContent>
            This Lead was qualified and automatically created{" "}
            <Link href={`/crm/opportunities/${opportunity.id}`} className="font-medium text-primary hover:underline">
              {opportunity.name}
            </Link>
            . Open it to build a Quotation.
          </CardContent>
        </Card>
      ) : lead.status === "closed_lost" || lead.status === "archived" ? (
        <p className="text-small text-neutral-500">
          This Lead is {LEAD_STATUS_LABEL[lead.status].toLowerCase()} and can no longer be qualified.
        </p>
      ) : (
        <QualifyLeadButton leadId={lead.id} />
      )}

      <ActivitiesSection
        ownerType="lead"
        ownerId={lead.id}
        activities={activities}
        revalidatePathTarget={`/crm/${id}`}
      />

      <Card>
        <CardHeader>
          <CardTitle>Activity History</CardTitle>
        </CardHeader>
        <CardContent>
          <LeadActivityTimeline events={activityEvents} />
        </CardContent>
      </Card>

      <Link href="/crm" className="text-small text-primary underline">
        ← Back to Leads
      </Link>
    </div>
  );
}
