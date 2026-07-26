import Link from "next/link";
import type { ImmigrationCase } from "@/features/immigration/types";
import { CASE_STATUS_LABEL, CASE_STATUS_BADGE_VARIANT } from "@/features/immigration/types";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function CaseListTable({ cases }: { cases: ImmigrationCase[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Applicant</TableHead>
          <TableHead>Case Number</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Opened</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {cases.map((c) => (
          <TableRow key={c.id}>
            <TableCell>
              <Link href={`/immigration/${c.id}`} className="font-medium text-primary hover:underline">
                {c.applicantName}
              </Link>
            </TableCell>
            <TableCell className="font-mono text-small text-neutral-700">{c.caseNumber}</TableCell>
            <TableCell>
              <Badge variant={CASE_STATUS_BADGE_VARIANT[c.status]}>{CASE_STATUS_LABEL[c.status]}</Badge>
            </TableCell>
            <TableCell className="text-neutral-500">{new Date(c.createdAt).toLocaleDateString()}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
