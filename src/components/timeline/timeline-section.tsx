"use client";

import { useState, useTransition } from "react";
import type { TimelineEntry } from "@/features/timeline/types";
import { loadMoreTimelineEntries } from "@/features/timeline/actions";
import { getRenderer } from "@/features/timeline/event-registry";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

/**
 * TimelineSection — THE Timeline Projection Engine's one UI component
 * (CRM Core phase, Milestone 5). Accepts `aggregateType`/`aggregateId`
 * and displays icon/title/description/timestamp/actor/metadata for every
 * event on that aggregate — nothing else is required for a future module
 * to adopt it (docs/timeline-engine/TIMELINE_ARCHITECTURE.md section 13).
 *
 * Replaces LeadActivityTimeline and OpportunityStageHistory — both were
 * narrower, single-purpose prototypes of exactly what this generalizes;
 * Lead and Opportunity are this engine's first two real consumers, the
 * same "prove it on two before calling it generic" pattern the Document
 * Checklist Engine and Activities Engine both already established.
 */
export function TimelineSection({
  aggregateType,
  aggregateId,
  initialEntries,
  initialCursor,
  actorNames = {},
}: {
  aggregateType: string;
  aggregateId: string;
  initialEntries: TimelineEntry[];
  initialCursor: number | null;
  /** Optional actor_id -> display name lookup (e.g. from getAssignableUsers()) — the Timeline Engine itself never joins to core.users, per the architecture doc's own "no join in the base read" performance note. */
  actorNames?: Record<string, string>;
}) {
  const [entries, setEntries] = useState(initialEntries);
  const [cursor, setCursor] = useState(initialCursor);
  const [isPending, startTransition] = useTransition();

  function loadMore() {
    if (cursor === null) return;
    startTransition(async () => {
      const page = await loadMoreTimelineEntries(aggregateType, aggregateId, cursor);
      setEntries((prev) => [...prev, ...page.entries]);
      setCursor(page.nextCursor);
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Timeline</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {entries.length === 0 ? (
          <p className="text-small text-neutral-500">No history yet.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {entries.map((entry) => {
              const renderer = getRenderer(entry.eventName);
              const Icon = renderer.icon;
              const description = renderer.description?.(entry.payload);
              const actorName = entry.actorId ? actorNames[entry.actorId] : undefined;
              const metadataEntries = Object.entries(entry.payload);

              return (
                <li key={entry.id} className="flex items-start gap-3 border-l-2 border-border pl-3">
                  <Icon size={16} className="mt-0.5 shrink-0 text-neutral-500" />
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-small font-medium">{renderer.title(entry.payload)}</span>
                      <span className="text-caption text-neutral-500">
                        {new Date(entry.createdAt).toLocaleString()}
                        {actorName && <> · by {actorName}</>}
                      </span>
                    </div>
                    {description && <p className="text-small text-neutral-700">{description}</p>}
                    {metadataEntries.length > 0 && (
                      <details className="text-caption text-neutral-500">
                        <summary className="cursor-pointer">Details</summary>
                        <dl className="ml-4 grid grid-cols-[auto_1fr] gap-x-2">
                          {metadataEntries.map(([key, value]) => (
                            <div key={key} className="contents">
                              <dt className="text-neutral-400">{key}</dt>
                              <dd>{typeof value === "object" ? JSON.stringify(value) : String(value)}</dd>
                            </div>
                          ))}
                        </dl>
                      </details>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {cursor !== null && (
          <Button size="sm" variant="outline" disabled={isPending} onClick={loadMore} className="self-start">
            {isPending ? "Loading..." : "Load more"}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
