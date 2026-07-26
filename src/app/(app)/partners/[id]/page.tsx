import { notFound } from "next/navigation";
import Link from "next/link";
import { getPartner, getAgreementsForPartner } from "@/features/partners/queries";
import { PARTNER_TYPE_LABEL } from "@/features/partners/types";
import { getActivitiesForOwner } from "@/features/activities/queries";
import { getTimeline } from "@/features/timeline/queries";
import { getAssignableUsers } from "@/features/crm/queries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AgreementsSection } from "@/components/partners/agreements-section";
import { ActivitiesSection } from "@/components/activities/activities-section";
import { TimelineSection } from "@/components/timeline/timeline-section";

export default async function PartnerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const partner = await getPartner(id);

  if (!partner) {
    notFound();
  }

  const [agreements, activities, timelinePage, assignableUsers] = await Promise.all([
    getAgreementsForPartner(id),
    getActivitiesForOwner("partner", id),
    getTimeline("partner", id),
    getAssignableUsers(),
  ]);

  const actorNames = Object.fromEntries(assignableUsers.map((u) => [u.id, u.fullName ?? u.email]));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/partners" className="text-small text-primary hover:underline">
          ← Back to Partners
        </Link>
        <div className="mt-2 flex items-center gap-3">
          <h1 className="text-h1">{partner.name}</h1>
          <Badge variant={partner.status === "active" ? "success" : "neutral"}>{partner.status}</Badge>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Overview</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <p className="text-caption text-neutral-500">Type</p>
              <p className="font-medium">{PARTNER_TYPE_LABEL[partner.partnerType]}</p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">Contact</p>
              <p className="font-medium">{partner.contactName ?? "—"}</p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">Email</p>
              <p className="font-medium">{partner.contactEmail ?? "—"}</p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">Default Commission</p>
              <p className="font-medium">{partner.defaultCommissionRate}%</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <AgreementsSection agreements={agreements} partnerId={id} revalidateTarget={`/partners/${id}`} />

      <ActivitiesSection
        ownerType="partner"
        ownerId={id}
        activities={activities}
        revalidatePathTarget={`/partners/${id}`}
      />

      <TimelineSection
        aggregateType="partner"
        aggregateId={id}
        initialEntries={timelinePage.entries}
        initialCursor={timelinePage.nextCursor}
        actorNames={actorNames}
      />
    </div>
  );
}
