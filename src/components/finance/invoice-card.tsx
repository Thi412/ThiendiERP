import type { Invoice } from "@/features/finance/types";
import { INVOICE_STATUS_LABEL, INVOICE_STATUS_BADGE_VARIANT } from "@/features/finance/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

function formatCurrency(amount: number, currency: string) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency }).format(amount);
}

/**
 * Invoice card — read-only. There is deliberately no "create Invoice"
 * button anywhere in CRM: this record only ever exists because Finance's
 * finance.handle_contract_signed() (migration 026) reacted to
 * ContractSigned (PROJECT_DOCUMENTATION.md §6, §7.3). If this card is
 * missing after a Contract shows "Signed," the Event Bus dispatcher simply
 * hasn't run yet (it polls on a schedule, README's "Event Bus dispatcher"
 * setup section) — not a sign anything is broken.
 */
export function InvoiceCard({ invoice }: { invoice: Invoice }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Invoice <span className="ml-2 font-mono text-small">{invoice.invoiceNumber}</span>
        </CardTitle>
        <Badge variant={INVOICE_STATUS_BADGE_VARIANT[invoice.status]}>
          {INVOICE_STATUS_LABEL[invoice.status]}
        </Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Installment</TableHead>
              <TableHead>Due Date</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {invoice.schedules.map((schedule) => (
              <TableRow key={schedule.id}>
                <TableCell>#{schedule.installmentNumber}</TableCell>
                <TableCell>{new Date(schedule.dueDate).toLocaleDateString()}</TableCell>
                <TableCell>{formatCurrency(schedule.amount, invoice.currency)}</TableCell>
                <TableCell className="capitalize">{schedule.status}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <dl className="grid grid-cols-[auto_1fr] justify-end gap-x-4 text-small">
          <dt className="text-right text-neutral-500">Total</dt>
          <dd className="text-right font-semibold">{formatCurrency(invoice.totalAmount, invoice.currency)}</dd>
          <dt className="text-right text-neutral-500">Paid</dt>
          <dd className="text-right">{formatCurrency(invoice.amountPaid, invoice.currency)}</dd>
        </dl>

        <p className="text-caption text-neutral-500">
          Created automatically by Finance when the Contract was Signed — never edited here.
        </p>
      </CardContent>
    </Card>
  );
}
