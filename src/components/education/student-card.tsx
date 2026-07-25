import type { Student } from "@/features/education/types";
import { STUDENT_STATUS_LABEL, STUDENT_STATUS_BADGE_VARIANT } from "@/features/education/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

/**
 * Student card — read-only, same reasoning as InvoiceCard
 * (components/finance/invoice-card.tsx): this record only exists because
 * education.handle_contract_signed() (migration 031) reacted to
 * ContractSigned and found at least one education line item
 * (PROJECT_DOCUMENTATION.md §6, §7.3). If a signed Contract had only
 * immigration/other line items, no card appears here — that is correct
 * behavior, not a missing feature.
 */
export function StudentCard({ student }: { student: Student }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Student <span className="ml-2 font-mono text-small">{student.studentCode}</span>
        </CardTitle>
        <Badge variant={STUDENT_STATUS_BADGE_VARIANT[student.status]}>
          {STUDENT_STATUS_LABEL[student.status]}
        </Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-small">
          <dt className="text-neutral-500">Name</dt>
          <dd>{student.fullName}</dd>
          <dt className="text-neutral-500">Email</dt>
          <dd>{student.email ?? "—"}</dd>
          <dt className="text-neutral-500">Phone</dt>
          <dd>{student.phone ?? "—"}</dd>
          <dt className="text-neutral-500">Enrolled</dt>
          <dd>{new Date(student.enrolledAt).toLocaleDateString()}</dd>
        </dl>

        <div>
          <p className="mb-1 text-small font-medium">Enrollments</p>
          <ul className="flex flex-col gap-1">
            {student.enrollments.map((enrollment) => (
              <li key={enrollment.id} className="text-small text-neutral-700">
                {enrollment.courseName} — <span className="capitalize">{enrollment.status}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-caption text-neutral-500">
          Created automatically by Education when the Contract was Signed — never edited here.
        </p>
      </CardContent>
    </Card>
  );
}
