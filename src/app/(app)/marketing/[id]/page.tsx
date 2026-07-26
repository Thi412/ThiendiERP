import { notFound } from "next/navigation";
import Link from "next/link";
import { getCampaign, getLeadsForCampaign } from "@/features/marketing/queries";
import { CAMPAIGN_CHANNEL_LABEL, CAMPAIGN_STATUS_LABEL, CAMPAIGN_STATUS_BADGE_VARIANT } from "@/features/marketing/types";
import { getActivitiesForOwner } from "@/features/activities/queries";
import { getTimeline } from "@/features/timeline/queries";
import { getAssignableUsers } from "@/features/crm/queries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CampaignStatusControl } from "@/components/marketing/campaign-forms";
import { ActivitiesSection } from "@/components/activities/activities-section";
import { TimelineSection } from "@/components/timeline/timeline-section";

/**
 * Campaign Detail — CRM Core continuation, Milestone 12. The Lead
 * Attribution list reads crm.leads directly filtered by campaign_id
 * (migration 076) — not a separate attribution table.
 */
export default async function CampaignDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const campaign = await getCampaign(id);

  if (!campaign) {
    notFound();
  }

  const [attributedLeads, activities, timelinePage, assignableUsers] = await Promise.all([
    getLeadsForCampaign(id),
    getActivitiesForOwner("campaign", id),
    getTimeline("campaign", id),
    getAssignableUsers(),
  ]);

  const actorNames = Object.fromEntries(assignableUsers.map((u) => [u.id, u.fullName ?? u.email]));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/marketing" className="text-small text-primary hover:underline">
          ← Back to Campaigns
        </Link>
        <div className="mt-2 flex items-center gap-3">
          <h1 className="text-h1">{campaign.name}</h1>
          <Badge variant={CAMPAIGN_STATUS_BADGE_VARIANT[campaign.status]}>
            {CAMPAIGN_STATUS_LABEL[campaign.status]}
          </Badge>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Overview</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <p className="text-caption text-neutral-500">Channel</p>
              <p className="font-medium">{CAMPAIGN_CHANNEL_LABEL[campaign.channel]}</p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">UTM campaign</p>
              <p className="font-mono font-medium">{campaign.utmCampaign ?? "—"}</p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">Budget</p>
              <p className="font-medium">
                {campaign.budget !== null
                  ? new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(campaign.budget)
                  : "—"}
              </p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">Leads Attributed</p>
              <p className="font-medium">{attributedLeads.length}</p>
            </div>
          </div>

          <CampaignStatusControl campaignId={id} status={campaign.status} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Lead Attribution</CardTitle>
        </CardHeader>
        <CardContent>
          {attributedLeads.length === 0 ? (
            <p className="text-small text-neutral-500">No Leads attributed to this Campaign yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Lead</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>UTM Source / Medium</TableHead>
                  <TableHead>Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {attributedLeads.map((lead) => (
                  <TableRow key={lead.leadId}>
                    <TableCell>
                      <Link href={`/crm/${lead.leadId}`} className="font-medium text-primary hover:underline">
                        {lead.fullName}
                      </Link>
                    </TableCell>
                    <TableCell className="capitalize">{lead.status}</TableCell>
                    <TableCell className="text-neutral-500">
                      {lead.utmSource ?? "—"} / {lead.utmMedium ?? "—"}
                    </TableCell>
                    <TableCell className="text-neutral-500">
                      {new Date(lead.createdAt).toLocaleDateString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ActivitiesSection
        ownerType="campaign"
        ownerId={id}
        activities={activities}
        revalidatePathTarget={`/marketing/${id}`}
      />

      <TimelineSection
        aggregateType="campaign"
        aggregateId={id}
        initialEntries={timelinePage.entries}
        initialCursor={timelinePage.nextCursor}
        actorNames={actorNames}
      />
    </div>
  );
}
