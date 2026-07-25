import type { LeadActivityEvent } from "@/features/crm/queries";
import { Badge } from "@/components/ui/badge";

const EVENT_LABEL: Record<string, string> = {
  LeadCreated: "Lead created",
  LeadReassigned: "Reassigned",
  LeadQualified: "Qualified into an Opportunity",
};

/**
 * A Lead's activity history — CRM Core phase, Milestone 2. Reads
 * `core.domain_events` filtered to this Lead's own aggregate_id
 * (features/crm/queries.ts's getLeadActivityHistory()). Deliberately NOT
 * the full Opportunity Timeline projection (a later, still-paused
 * milestone) — this is a narrower, self-contained history for one Lead,
 * showing whatever events already exist for it (LeadCreated,
 * LeadReassigned, LeadQualified today; any future event automatically
 * appears here too, since this reads by aggregate_id, not a hardcoded
 * event-name list).
 */
export function LeadActivityTimeline({ events }: { events: LeadActivityEvent[] }) {
  if (events.length === 0) {
    return <p className="text-small text-neutral-500">No activity recorded yet.</p>;
  }

  return (
    <ul className="flex flex-col gap-3">
      {events.map((event) => (
        <li key={event.id} className="flex items-start gap-3 border-l-2 border-border pl-3">
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2">
              <Badge variant="neutral">{EVENT_LABEL[event.eventName] ?? event.eventName}</Badge>
              <span className="text-caption text-neutral-500">
                {new Date(event.createdAt).toLocaleString()}
              </span>
            </div>
            {event.eventName === "LeadReassigned" && (
              <p className="text-small text-neutral-700">Reassigned to a different consultant.</p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
