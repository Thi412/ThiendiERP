import Link from "next/link";
import type { Opportunity } from "@/features/crm/types";
import { OPPORTUNITY_STATUS_LABEL, OPPORTUNITY_STATUS_BADGE_VARIANT } from "@/features/crm/types";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

function formatCurrency(amount: number | null, currency: string) {
  if (amount === null) return "—";
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency }).format(amount);
}

/** Opportunity List — table view. CRM Core phase, Milestone 3. */
export function OpportunityListTable({ opportunities }: { opportunities: Opportunity[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Value</TableHead>
          <TableHead>Probability</TableHead>
          <TableHead>Expected close</TableHead>
          <TableHead>Created</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {opportunities.map((opp) => (
          <TableRow key={opp.id}>
            <TableCell>
              <Link href={`/crm/opportunities/${opp.id}`} className="font-medium text-primary hover:underline">
                {opp.name}
              </Link>
            </TableCell>
            <TableCell>
              <Badge variant={OPPORTUNITY_STATUS_BADGE_VARIANT[opp.status]}>
                {OPPORTUNITY_STATUS_LABEL[opp.status]}
              </Badge>
            </TableCell>
            <TableCell>{formatCurrency(opp.estimatedValue, opp.currency)}</TableCell>
            <TableCell>{opp.probability}%</TableCell>
            <TableCell className="text-neutral-500">
              {opp.expectedCloseDate ? new Date(opp.expectedCloseDate).toLocaleDateString() : "—"}
            </TableCell>
            <TableCell className="text-neutral-500">{new Date(opp.createdAt).toLocaleDateString()}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
