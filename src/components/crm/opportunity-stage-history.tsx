import type { OpportunityStageEvent } from "@/features/crm/queries";
import { Badge } from "@/components/ui/badge";

const EVENT_LABEL: Record<string, string> = {
  OpportunityStageChanged: "Stage changed",
  OpportunityWon: "Marked Won",
  OpportunityLost: "Marked Lost",
  OpportunityReassigned: "Reassigned",
};

/**
 * Stage history — CRM Core phase, Milestone 3. Same shape as
 * LeadActivityTimeline (Milestone 2): reads core.domain_events filtered
 * to this Opportunity's own aggregate_id
 * (features/crm/queries.ts's getOpportunityStageHistory()). Not the full
 * Opportunity Timeline projection (still a later, paused milestone).
 */
export function OpportunityStageHistory({ events }: { events: OpportunityStageEvent[] }) {
  if (events.length === 0) {
    return <p className="text-small text-neutral-500">No stage changes recorded yet.</p>;
  }

  return (
    <ul className="flex flex-col gap-3">
      {events.map((event) => {
        const payload = event.payload;
        return (
          <li key={event.id} className="flex items-start gap-3 border-l-2 border-border pl-3">
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center gap-2">
                <Badge variant="neutral">{EVENT_LABEL[event.eventName] ?? event.eventName}</Badge>
                <span className="text-caption text-neutral-500">{new Date(event.createdAt).toLocaleString()}</span>
              </div>
              {event.eventName === "OpportunityStageChanged" && (
                <p className="text-small text-neutral-700">
                  {String(payload.previous_status ?? "?")} → {String(payload.new_status ?? "?")}
                </p>
              )}
              {event.eventName === "OpportunityLost" && payload.reason ? (
                <p className="text-small text-neutral-700">Reason: {String(payload.reason)}</p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
