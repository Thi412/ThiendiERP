import { notFound } from "next/navigation";
import Link from "next/link";
import { getUniversity, getAgreementsForUniversity } from "@/features/partners/queries";
import { getActivitiesForOwner } from "@/features/activities/queries";
import { getTimeline } from "@/features/timeline/queries";
import { getAssignableUsers } from "@/features/crm/queries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AgreementsSection } from "@/components/partners/agreements-section";
import { ActivitiesSection } from "@/components/activities/activities-section";
import { TimelineSection } from "@/components/timeline/timeline-section";

export default async function UniversityDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const university = await getUniversity(id);

  if (!university) {
    notFound();
  }

  const [agreements, activities, timelinePage, assignableUsers] = await Promise.all([
    getAgreementsForUniversity(id),
    getActivitiesForOwner("university", id),
    getTimeline("university", id),
    getAssignableUsers(),
  ]);

  const actorNames = Object.fromEntries(assignableUsers.map((u) => [u.id, u.fullName ?? u.email]));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/partners/universities" className="text-small text-primary hover:underline">
          ← Back to Universities
        </Link>
        <div className="mt-2 flex items-center gap-3">
          <h1 className="text-h1">{university.name}</h1>
          <Badge variant={university.status === "active" ? "success" : "neutral"}>{university.status}</Badge>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Overview</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <p className="text-caption text-neutral-500">Country</p>
              <p className="font-medium">{university.country ?? "—"}</p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">Website</p>
              <p className="font-medium">{university.website ?? "—"}</p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">Contact email</p>
              <p className="font-medium">{university.contactEmail ?? "—"}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <AgreementsSection
        agreements={agreements}
        universityId={id}
        revalidateTarget={`/partners/universities/${id}`}
      />

      <ActivitiesSection
        ownerType="university"
        ownerId={id}
        activities={activities}
        revalidatePathTarget={`/partners/universities/${id}`}
      />

      <TimelineSection
        aggregateType="university"
        aggregateId={id}
        initialEntries={timelinePage.entries}
        initialCursor={timelinePage.nextCursor}
        actorNames={actorNames}
      />
    </div>
  );
}
