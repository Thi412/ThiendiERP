/**
 * Timeline Projection Engine — CRM Core phase, Milestone 5. A read-only
 * projection over core.domain_events, NOT a second event store — see
 * docs/timeline-engine/TIMELINE_ARCHITECTURE.md for the full design.
 * Scoped to one aggregate's own event history (aggregateType +
 * aggregateId), the same scope LeadActivityTimeline and
 * OpportunityStageHistory each separately proved out before this engine
 * generalized them — both are now implemented as <TimelineSection />
 * underneath, no longer separate components.
 */

export interface TimelineEntry {
  id: string;
  eventName: string;
  aggregateType: string;
  aggregateId: string;
  payload: Record<string, unknown>;
  correlationId: string | null;
  actorId: string | null;
  createdAt: string;
  sequenceNumber: number;
}

export interface TimelinePage {
  entries: TimelineEntry[];
  nextCursor: number | null;
}
