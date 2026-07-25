import type { ImmigrationCase } from "@/features/immigration/types";
import { CASE_STATUS_LABEL, CASE_STATUS_BADGE_VARIANT } from "@/features/immigration/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

/**
 * Immigration Case card — read-only, same reasoning as InvoiceCard and
 * StudentCard: this record only exists because
 * immigration.handle_contract_signed() (migration 035) reacted to
 * ContractSigned and found at least one immigration line item
 * (PROJECT_DOCUMENTATION.md §6, §7.3). Document checklist, medical/
 * biometric tracking, and embassy status (SRS-020 §7–§9) are future work —
 * this card only shows what this round actually built.
 */
export function ImmigrationCaseCard({ immigrationCase }: { immigrationCase: ImmigrationCase }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Immigration Case <span className="ml-2 font-mono text-small">{immigrationCase.caseNumber}</span>
        </CardTitle>
        <Badge variant={CASE_STATUS_BADGE_VARIANT[immigrationCase.status]}>
          {CASE_STATUS_LABEL[immigrationCase.status]}
        </Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-small">
          <dt className="text-neutral-500">Applicant</dt>
          <dd>{immigrationCase.applicantName}</dd>
          <dt className="text-neutral-500">Email</dt>
          <dd>{immigrationCase.applicantEmail ?? "—"}</dd>
          <dt className="text-neutral-500">Phone</dt>
          <dd>{immigrationCase.applicantPhone ?? "—"}</dd>
          <dt className="text-neutral-500">Opened</dt>
          <dd>{new Date(immigrationCase.createdAt).toLocaleDateString()}</dd>
        </dl>

        <p className="text-caption text-neutral-500">
          Created automatically by Immigration when the Contract was Signed. Document checklist,
          medical/biometric tracking, and embassy status are future work (SRS-020).
        </p>
      </CardContent>
    </Card>
  );
}
