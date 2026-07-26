import type { EmailOutboxEntry } from "@/features/automation/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/**
 * Email outbox — CRM Core continuation, Milestone 15. Every row here was
 * rendered by an active `send_email` Automation Rule and queued, never
 * actually sent — see automation.email_outbox's own table comment
 * (migration 081) for why: no email provider is configured anywhere in
 * this codebase. Wiring this outbox to a real provider (Resend/SendGrid/
 * SES/etc.) is the one remaining decision for a human to make before
 * "Email automation" is more than infrastructure.
 */
export function EmailOutboxSection({ entries }: { entries: EmailOutboxEntry[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Email Outbox</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-small text-neutral-500">
          No email provider is configured yet — every row below is rendered and queued, not sent. Wiring this
          outbox to a real provider (Resend/SendGrid/SES) is a decision for the team to make.
        </p>
        {entries.length === 0 ? (
          <p className="text-small text-neutral-500">No queued emails yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Subject</TableHead>
                <TableHead>Recipient</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Queued</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.map((e) => (
                <TableRow key={e.id}>
                  <TableCell>{e.subject ?? "—"}</TableCell>
                  <TableCell>{e.recipient ?? "—"}</TableCell>
                  <TableCell>
                    <Badge variant={e.status === "sent" ? "success" : e.status === "failed" ? "danger" : "warning"}>
                      {e.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-neutral-500">{new Date(e.createdAt).toLocaleString()}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
