import Link from "next/link";
import type { Student } from "@/features/education/types";
import { STUDENT_STATUS_LABEL, STUDENT_STATUS_BADGE_VARIANT } from "@/features/education/types";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function StudentListTable({ students }: { students: Student[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Student Code</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Enrolled</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {students.map((student) => (
          <TableRow key={student.id}>
            <TableCell>
              <Link href={`/education/${student.id}`} className="font-medium text-primary hover:underline">
                {student.fullName}
              </Link>
            </TableCell>
            <TableCell className="font-mono text-small text-neutral-700">{student.studentCode}</TableCell>
            <TableCell>
              <Badge variant={STUDENT_STATUS_BADGE_VARIANT[student.status]}>
                {STUDENT_STATUS_LABEL[student.status]}
              </Badge>
            </TableCell>
            <TableCell className="text-neutral-500">{new Date(student.enrolledAt).toLocaleDateString()}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
