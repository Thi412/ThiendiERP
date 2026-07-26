import { notFound } from "next/navigation";
import Link from "next/link";
import { getInvoice, getPaymentsForInvoice } from "@/features/finance/queries";
import { getAssignableUsers } from "@/features/crm/queries";
import { getActivitiesForOwner } from "@/features/activities/queries";
import { getTimeline } from "@/features/timeline/queries";
import { INVOICE_STATUS_LABEL, INVOICE_STATUS_BADGE_VARIANT } from "@/features/finance/types";
import { hasPermission } from "@/lib/auth/permissions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RecordPaymentForm, CancelInvoiceControl } from "@/components/finance/record-payment-form";
import { ActivitiesSection } from "@/components/activities/activities-section";
import { TimelineSection } from "@/components/timeline/timeline-section";

function formatCurrency(amount: number, currency: string) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency }).format(amount);
}

/**
 * Invoice Detail — CRM Core phase, Milestone 10. Fifth module (Lead,
 * Opportunity, Student, Immigration Case, now Invoice) proving the
 * Activities/Timeline engines generalize with zero engine-level changes.
 * No Checklist here — Finance never wired the Document Checklist Engine
 * to Invoices (no business need was ever specified for it), unlike
 * Education/Immigration.
 */
export default async function InvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const invoice = await getInvoice(id);

  if (!invoice) {
    notFound();
  }

  const [payments, canCancel, activities, timelinePage, assignableUsers] = await Promise.all([
    getPaymentsForInvoice(id),
    hasPermission("finance.invoice.cancel"),
    getActivitiesForOwner("invoice", id),
    getTimeline("invoice", id),
    getAssignableUsers(),
  ]);

  const actorNames = Object.fromEntries(assignableUsers.map((u) => [u.id, u.fullName ?? u.email]));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/finance" className="text-small text-primary hover:underline">
          ← Back to Invoices
        </Link>
        <div className="mt-2 flex items-center gap-3">
          <h1 className="text-h1 font-mono">{invoice.invoiceNumber}</h1>
          <Badge variant={INVOICE_STATUS_BADGE_VARIANT[invoice.status]}>
            {INVOICE_STATUS_LABEL[invoice.status]}
          </Badge>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Overview</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <p className="text-caption text-neutral-500">Total</p>
              <p className="font-medium">{formatCurrency(invoice.totalAmount, invoice.currency)}</p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">Paid</p>
              <p className="font-medium">{formatCurrency(invoice.amountPaid, invoice.currency)}</p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">Remaining</p>
              <p className="font-medium">
                {formatCurrency(invoice.totalAmount - invoice.amountPaid, invoice.currency)}
              </p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">Linked Opportunity</p>
              <Link
                href={`/crm/opportunities/${invoice.opportunityId}`}
                className="font-medium text-primary hover:underline"
              >
                View Opportunity
              </Link>
            </div>
          </div>

          <RecordPaymentForm invoice={invoice} />
          {canCancel && invoice.status !== "paid" && invoice.status !== "cancelled" && (
            <CancelInvoiceControl invoiceId={id} />
          )}
        </CardContent>
      </Card>

      {invoice.schedules.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Payment Schedule</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoice.schedules.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>{s.installmentNumber}</TableCell>
                    <TableCell>{new Date(s.dueDate).toLocaleDateString()}</TableCell>
                    <TableCell>{formatCurrency(s.amount, invoice.currency)}</TableCell>
                    <TableCell>
                      <Badge variant={s.status === "paid" ? "success" : s.status === "overdue" ? "danger" : "info"}>
                        {s.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Payments Recorded</CardTitle>
        </CardHeader>
        <CardContent>
          {payments.length === 0 ? (
            <p className="text-small text-neutral-500">No payments recorded yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Amount</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead>Paid At</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>{formatCurrency(p.amount, invoice.currency)}</TableCell>
                    <TableCell className="capitalize">{p.method.replace("_", " ")}</TableCell>
                    <TableCell>{p.reference ?? "—"}</TableCell>
                    <TableCell className="text-neutral-500">{new Date(p.paidAt).toLocaleString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ActivitiesSection
        ownerType="invoice"
        ownerId={id}
        activities={activities}
        revalidatePathTarget={`/finance/${id}`}
      />

      <TimelineSection
        aggregateType="invoice"
        aggregateId={id}
        initialEntries={timelinePage.entries}
        initialCursor={timelinePage.nextCursor}
        actorNames={actorNames}
      />
    </div>
  );
}
