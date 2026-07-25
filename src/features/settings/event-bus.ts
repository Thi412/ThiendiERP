"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { SettingsActionResult } from "./actions";

/**
 * Event Bus Dead Letter Queue review — SRS-024 §9. Previously reachable
 * only via the service-role client (Phase 1's original design); migration
 * 039 added a real RLS SELECT policy for `authenticated` users holding
 * `core.event_bus.manage`, and migration 040 added the replay function.
 */

export interface DeadLetterEntry {
  id: string;
  eventName: string;
  aggregateId: string;
  failureReason: string | null;
  attemptCount: number;
  createdAt: string;
  resolvedAt: string | null;
}

export async function getDeadLetterEntries(): Promise<DeadLetterEntry[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("domain_events_dead_letter")
    .select("id, event_name, aggregate_id, failure_reason, attempt_count, created_at, resolved_at")
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Failed to load Dead Letter Queue: ${error.message}`);
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    eventName: row.event_name,
    aggregateId: row.aggregate_id,
    failureReason: row.failure_reason,
    attemptCount: row.attempt_count,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at,
  }));
}

export async function replayDeadLetterEvent(dlqId: string): Promise<SettingsActionResult> {
  const supabase = await createClient();

  const { error } = await supabase.rpc("replay_dead_letter_event", { p_dead_letter_id: dlqId });

  if (error) {
    // core.replay_dead_letter_event() (migration 040) raises deliberately
    // user-appropriate exception text, safe to surface as-is.
    return { success: false, error: error.message };
  }

  revalidatePath("/settings/event-bus");
  return { success: true };
}
