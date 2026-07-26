import Link from "next/link";
import type { Invoice } from "@/features/finance/types";
import { INVOICE_STATUS_LABEL, INVOICE_STATUS_BADGE_VARIANT } from "@/features/finance/types";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

function formatCurrency(amount: number, currency: string) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency }).format(amount);
}

export function InvoiceListTable({ invoices }: { invoices: Invoice[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Invoice Number</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Total</TableHead>
          <TableHead>Paid</TableHead>
          <TableHead>Issued</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {invoices.map((inv) => (
          <TableRow key={inv.id}>
            <TableCell>
              <Link href={`/finance/${inv.id}`} className="font-mono font-medium text-primary hover:underline">
                {inv.invoiceNumber}
              </Link>
            </TableCell>
            <TableCell>
              <Badge variant={INVOICE_STATUS_BADGE_VARIANT[inv.status]}>{INVOICE_STATUS_LABEL[inv.status]}</Badge>
            </TableCell>
            <TableCell>{formatCurrency(inv.totalAmount, inv.currency)}</TableCell>
            <TableCell>{formatCurrency(inv.amountPaid, inv.currency)}</TableCell>
            <TableCell className="text-neutral-500">{new Date(inv.issuedAt).toLocaleDateString()}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
