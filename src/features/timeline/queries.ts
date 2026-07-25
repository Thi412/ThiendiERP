import { createClient } from "@/lib/supabase/server";
import type { TimelineEntry, TimelinePage } from "./types";

const PAGE_SIZE = 20;

/**
 * The Timeline Engine's one read function — Option A per
 * docs/timeline-engine/TIMELINE_ARCHITECTURE.md section 4: a direct,
 * RLS-scoped read of core.domain_events, filtered to one aggregate. No
 * dedicated projection table, no Postgres function (the query is simple
 * enough that a thin server-side wrapper is unnecessary — see the
 * architecture doc's own section 9 for why this was a Phase 3 judgment
 * call, not a Phase 2 commitment either way).
 *
 * Cursor-based pagination (section 11): `beforeSequence` is the oldest
 * `sequenceNumber` already loaded; passing it back fetches the next,
 * older page. No `OFFSET`, so no skipped/duplicated rows if new events
 * arrive between page loads.
 */
export async function getTimeline(
  aggregateType: string,
  aggregateId: string,
  beforeSequence?: number,
): Promise<TimelinePage> {
  const supabase = await createClient();

  let query = supabase
    .from("domain_events")
    .select(
      "id, event_name, aggregate_type, aggregate_id, payload, correlation_id, actor_id, created_at, sequence_number",
    )
    .eq("aggregate_type", aggregateType)
    .eq("aggregate_id", aggregateId)
    .order("sequence_number", { ascending: false })
    .limit(PAGE_SIZE);

  if (beforeSequence !== undefined) {
    query = query.lt("sequence_number", beforeSequence);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Failed to load Timeline: ${error.message}`);
  }

  const entries: TimelineEntry[] = (data ?? []).map((row) => ({
    id: row.id,
    eventName: row.event_name,
    aggregateType: row.aggregate_type,
    aggregateId: row.aggregate_id,
    payload: row.payload as Record<string, unknown>,
    correlationId: row.correlation_id,
    actorId: row.actor_id,
    createdAt: row.created_at,
    sequenceNumber: row.sequence_number,
  }));

  const nextCursor = entries.length === PAGE_SIZE ? entries[entries.length - 1]!.sequenceNumber : null;

  return { entries, nextCursor };
}
