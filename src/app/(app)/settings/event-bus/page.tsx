import { getDeadLetterEntries } from "@/features/settings/event-bus";
import { hasPermission } from "@/lib/auth/permissions";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ReplayDlqButton } from "@/components/settings/replay-dlq-button";

/**
 * Event Bus Dead Letter Queue review — SRS-024 §9. Every event here failed
 * all 5 retry attempts (PROJECT_DOCUMENTATION.md §8.1's backoff schedule)
 * in the Event Bus dispatcher. Replaying resets the original event so the
 * dispatcher picks it up again on its next run — it does not re-run the
 * subscriber inline from this screen.
 */
export default async function EventBusPage() {
  const canManage = await hasPermission("core.event_bus.manage");

  if (!canManage) {
    return (
      <EmptyState
        title="No access"
        description="You do not have core.event_bus.manage. Ask a CEO or Super Admin for access."
      />
    );
  }

  const entries = await getDeadLetterEntries();
  const unresolved = entries.filter((e) => !e.resolvedAt);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-h1">Event Bus — Dead Letter Queue</h1>
        <p className="mt-1 text-body text-neutral-700">
          Events that failed every retry attempt. Replay after fixing the underlying cause.
        </p>
      </div>

      {unresolved.length === 0 ? (
        <EmptyState title="Nothing here" description="No unresolved dead-lettered events." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Event</TableHead>
              <TableHead>Failure reason</TableHead>
              <TableHead>Attempts</TableHead>
              <TableHead>Created</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {unresolved.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell className="font-mono">{entry.eventName}</TableCell>
                <TableCell className="max-w-xs truncate text-small text-neutral-700">
                  {entry.failureReason ?? "—"}
                </TableCell>
                <TableCell>
                  <Badge variant="danger">{entry.attemptCount}</Badge>
                </TableCell>
                <TableCell className="text-small text-neutral-500">
                  {new Date(entry.createdAt).toLocaleString()}
                </TableCell>
                <TableCell>
                  <ReplayDlqButton dlqId={entry.id} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
