"use server";

import { getTimeline } from "./queries";
import type { TimelinePage } from "./types";

/** "Load more" — CRM Core phase, Milestone 5. Cursor pagination, server-side. */
export async function loadMoreTimelineEntries(
  aggregateType: string,
  aggregateId: string,
  beforeSequence: number,
): Promise<TimelinePage> {
  return getTimeline(aggregateType, aggregateId, beforeSequence);
}
