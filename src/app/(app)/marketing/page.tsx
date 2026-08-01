import Link from "next/link";
import { getCampaigns } from "@/features/marketing/queries";
import {
  CAMPAIGN_CHANNEL_LABEL,
  CAMPAIGN_STATUS_LABEL,
  CAMPAIGN_STATUS_BADGE_VARIANT,
} from "@/features/marketing/types";
import { hasPermission } from "@/lib/auth/permissions";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CreateCampaignForm } from "@/components/marketing/campaign-forms";

/**
 * Campaign List — CRM Core continuation, Milestone 12 (Marketing CRM).
 * Replaces the Phase 8 ComingSoon placeholder.
 * Explicit `marketing.campaign.view` gate + hides Create form without
 * `marketing.campaign.create` (RBAC navigation audit).
 */
export default async function MarketingPage() {
  const canView = await hasPermission("marketing.campaign.view");
  if (!canView) {
    return (
      <EmptyState
        title="No access"
        description="You do not have marketing.campaign.view. Ask a Branch Manager, HR, CEO, or Super Admin for access."
      />
    );
  }

  const [campaigns, canCreate] = await Promise.all([getCampaigns(), hasPermission("marketing.campaign.create")]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-h1">Marketing</h1>
        <p className="mt-1 text-body text-neutral-700">
          Campaigns and Lead attribution. Every Lead can carry a UTM source/medium/campaign and an optional link
          to the Campaign that generated it.
        </p>
      </div>

      {canCreate && <CreateCampaignForm />}

      {campaigns.length === 0 ? (
        <EmptyState title="No Campaigns yet" description="Create your first Campaign to start tracking attribution." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Channel</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Budget</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {campaigns.map((c) => (
              <TableRow key={c.id}>
                <TableCell>
                  <Link href={`/marketing/${c.id}`} className="font-medium text-primary hover:underline">
                    {c.name}
                  </Link>
                </TableCell>
                <TableCell>{CAMPAIGN_CHANNEL_LABEL[c.channel]}</TableCell>
                <TableCell>
                  <Badge variant={CAMPAIGN_STATUS_BADGE_VARIANT[c.status]}>{CAMPAIGN_STATUS_LABEL[c.status]}</Badge>
                </TableCell>
                <TableCell>
                  {c.budget !== null
                    ? new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(c.budget)
                    : "—"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
