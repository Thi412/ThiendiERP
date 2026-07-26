import { notFound } from "next/navigation";
import Link from "next/link";
import { getStudent } from "@/features/education/queries";
import { getAssignableUsers } from "@/features/crm/queries";
import { getActivitiesForOwner } from "@/features/activities/queries";
import { getChecklistForOwner } from "@/features/documents/queries";
import { getTimeline } from "@/features/timeline/queries";
import { STUDENT_STATUS_LABEL, STUDENT_STATUS_BADGE_VARIANT } from "@/features/education/types";
import { hasPermission } from "@/lib/auth/permissions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StudentStatusControl } from "@/components/education/student-status-control";
import { ActivitiesSection } from "@/components/activities/activities-section";
import { ChecklistCard } from "@/components/documents/checklist-card";
import { TimelineSection } from "@/components/timeline/timeline-section";

/**
 * Student Detail — CRM Core phase, Milestone 8. First real detail page
 * for a module that isn't Lead/Opportunity, directly proving the
 * "reusable by every future module" claim behind the Checklist,
 * Activities, and Timeline engines: every section below is the exact
 * same generic component already used elsewhere, parameterized to
 * `student`/`education_enrollment` instead of `lead`/`opportunity`, with
 * zero engine-level changes required.
 */
export default async function StudentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const student = await getStudent(id);

  if (!student) {
    notFound();
  }

  const [canManageStatus, activities, checklist, timelinePage, assignableUsers] = await Promise.all([
    hasPermission("education.student.manage_status"),
    getActivitiesForOwner("student", id),
    getChecklistForOwner("education_enrollment", id),
    getTimeline("student", id),
    getAssignableUsers(),
  ]);

  const actorNames = Object.fromEntries(assignableUsers.map((u) => [u.id, u.fullName ?? u.email]));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/education" className="text-small text-primary hover:underline">
          ← Back to Students
        </Link>
        <div className="mt-2 flex items-center gap-3">
          <h1 className="text-h1">{student.fullName}</h1>
          <Badge variant={STUDENT_STATUS_BADGE_VARIANT[student.status]}>
            {STUDENT_STATUS_LABEL[student.status]}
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
              <p className="text-caption text-neutral-500">Student code</p>
              <p className="font-mono font-medium">{student.studentCode}</p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">Email</p>
              <p className="font-medium">{student.email ?? "—"}</p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">Phone</p>
              <p className="font-medium">{student.phone ?? "—"}</p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">Enrolled</p>
              <p className="font-medium">{new Date(student.enrolledAt).toLocaleDateString()}</p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">Linked Opportunity</p>
              <Link
                href={`/crm/opportunities/${student.opportunityId}`}
                className="font-medium text-primary hover:underline"
              >
                View Opportunity
              </Link>
            </div>
          </div>

          {student.enrollments.length > 0 && (
            <div>
              <p className="mb-1 text-caption text-neutral-500">Enrollments</p>
              <div className="flex flex-wrap gap-1">
                {student.enrollments.map((e) => (
                  <Badge key={e.id} variant="neutral">
                    {e.courseName}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {canManageStatus && (
            <div className="border-t border-border pt-4">
              <StudentStatusControl student={student} />
            </div>
          )}
        </CardContent>
      </Card>

      {checklist && <ChecklistCard instance={checklist} revalidatePathTarget={`/education/${id}`} />}

      <ActivitiesSection
        ownerType="student"
        ownerId={id}
        activities={activities}
        revalidatePathTarget={`/education/${id}`}
      />

      <TimelineSection
        aggregateType="student"
        aggregateId={id}
        initialEntries={timelinePage.entries}
        initialCursor={timelinePage.nextCursor}
        actorNames={actorNames}
      />
    </div>
  );
}
