// Event Bus Dispatcher — PROJECT_DOCUMENTATION.md §8.1, Phase 1
// Implementation Plan Workstream H.
//
// Reads undelivered rows from core.domain_events, invokes the registered
// handler for each event_name, and applies the retry/backoff/dead-letter
// rules from PROJECT_DOCUMENTATION.md §8.1. This function uses the
// service-role key deliberately — it is the one legitimate place in the
// whole system that needs to see events across every tenant/company in
// order to deliver them; see lib/supabase/service-role.ts's comment for why
// this exception exists and where the line is drawn.
//
// Deploy + schedule:
//   supabase functions deploy event-dispatcher
// Then schedule it to run every ~10–30 seconds via either:
//   (a) Supabase's built-in Cron (Dashboard → Edge Functions → Schedules), or
//   (b) pg_cron calling net.http_post against this function's URL, or
//   (c) an external scheduler (e.g. a GitHub Actions cron workflow) hitting
//       the function URL with the service-role key as a bearer token.
// Phase 1 does not mandate which — pick whichever is available in your
// Supabase plan and record the choice in Settings' Event Bus configuration
// (SRS-024 §9) once that module exists.

// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";

const RETRY_BACKOFF_MS = [60_000, 300_000, 1_800_000, 7_200_000, 43_200_000]; // 1m,5m,30m,2h,12h
const MAX_ATTEMPTS = RETRY_BACKOFF_MS.length;
const BATCH_SIZE = 50;

interface DomainEventRow {
  id: string;
  aggregate_id: string;
  aggregate_type: string;
  event_name: string;
  payload: Record<string, unknown>;
  attempt_count: number;
  // Added for Automation Center (Milestone 15) — automationSubscriber()
  // needs the real company_id/branch_id/actor_id columns (migration
  // 061's security patch, migration 055's foundation), since most event
  // payloads — unlike ContractSigned's own, which happens to carry
  // company_id/branch_id in its JSON for its own subscribers' purposes —
  // don't include these fields in their payload JSON at all.
  company_id: string | null;
  branch_id: string | null;
  actor_id: string | null;
}

type SubscriberHandler = (
  event: DomainEventRow,
  supabase: ReturnType<typeof createClient>,
) => Promise<void>;

/**
 * Subscriber registry — Phase 1 seeded exactly one real subscriber
 * (core.role_assigned), matching the Phase 1 Implementation Plan's
 * Definition of Done (§1, item 3). ONE EVENT MAY HAVE MULTIPLE
 * SUBSCRIBERS — e.g. ContractSigned is subscribed to by Finance here, and
 * will independently be subscribed to by Education and Immigration in
 * their own rounds, each appending its own entry to the same array rather
 * than overwriting another module's handler.
 *
 * Every handler MUST be idempotent: check its own module's
 * processed_events for (event.id, subscriberName) before performing its
 * side effect (or delegate to a SECURITY DEFINER Postgres function that
 * does, as Finance's entry below does) — never share an idempotency table
 * across subscribers, since two modules marking the same row would let
 * one module's replay accidentally suppress another's.
 */
const SUBSCRIBER_REGISTRY: Record<string, Array<{ subscriberName: string; handler: SubscriberHandler }>> = {
  "core.role_assigned": [
    {
      subscriberName: "core.role_assigned_notifier",
      handler: async (event, supabase) => {
        const subscriberName = "core.role_assigned_notifier";

        // Idempotency check (PROJECT_DOCUMENTATION.md §7.4) — the exact
        // mechanism the Phase 1 Definition of Done requires proving.
        const { data: alreadyProcessed } = await supabase
          .from("processed_events")
          .select("event_id")
          .eq("event_id", event.id)
          .eq("subscriber_name", subscriberName)
          .maybeSingle();

        if (alreadyProcessed) {
          console.log(`[dispatcher] ${event.id} already processed by ${subscriberName} — no-op`);
          return;
        }

        const userId = event.payload.user_id as string;

        const { error: notifyError } = await supabase.from("notifications").insert({
          user_id: userId,
          title: "Your role has been updated",
          body: "An administrator changed your assigned role or branch.",
          channel: "in_app",
          status: "pending",
        });

        if (notifyError) {
          throw new Error(`notification insert failed: ${notifyError.message}`);
        }

        const { error: markError } = await supabase
          .from("processed_events")
          .insert({ event_id: event.id, subscriber_name: subscriberName });

        if (markError) {
          throw new Error(`processed_events insert failed: ${markError.message}`);
        }
      },
    },
  ],

  // Phase 2/5's first real cross-module subscriber — Finance reacting to
  // Contract Signed (PROJECT_DOCUMENTATION.md §7.3). The actual work
  // happens inside finance.handle_contract_signed() (migration 026), a
  // SECURITY DEFINER Postgres function whose idempotency check lives in
  // finance.processed_events — this handler is a thin RPC call, not a
  // second place idempotency logic could drift out of sync.
  ContractSigned: [
    {
      subscriberName: "finance.contract_signed_invoice_creator",
      handler: async (event, supabase) => {
        const payload = event.payload as {
          contract_id: string;
          opportunity_id: string;
          company_id: string;
          branch_id: string;
          total_value: number;
          currency: string;
        };

        const { error } = await supabase.schema("finance").rpc("handle_contract_signed", {
          p_event_id: event.id,
          p_contract_id: payload.contract_id,
          p_opportunity_id: payload.opportunity_id,
          p_company_id: payload.company_id,
          p_branch_id: payload.branch_id,
          p_total_value: payload.total_value,
          p_currency: payload.currency,
        });

        if (error) {
          throw new Error(`finance.handle_contract_signed failed: ${error.message}`);
        }
      },
    },
    // Education and Immigration append their own { subscriberName, handler }
    // entries to this same array in their own rounds — never a new
    // top-level "ContractSigned2" key or a replacement of this array.
    {
      subscriberName: "education.contract_signed_student_creator",
      handler: async (event, supabase) => {
        const payload = event.payload as {
          contract_id: string;
          opportunity_id: string;
          company_id: string;
          branch_id: string;
          line_items: unknown;
          customer_name?: string;
          customer_email?: string;
          customer_phone?: string;
          assigned_to?: string;
        };

        // No-op internally (via its own line_items filter) if this
        // Contract has no education product — SRS-017 §2a. The dispatcher
        // itself does not need to know that filter exists; it just calls
        // every registered subscriber for the event, same as Finance's.
        const { error } = await supabase.schema("education").rpc("handle_contract_signed", {
          p_event_id: event.id,
          p_contract_id: payload.contract_id,
          p_opportunity_id: payload.opportunity_id,
          p_company_id: payload.company_id,
          p_branch_id: payload.branch_id,
          p_line_items: payload.line_items,
          p_customer_name: payload.customer_name ?? null,
          p_customer_email: payload.customer_email ?? null,
          p_customer_phone: payload.customer_phone ?? null,
          p_assigned_to: payload.assigned_to ?? null,
        });

        if (error) {
          throw new Error(`education.handle_contract_signed failed: ${error.message}`);
        }
      },
    },
    // Immigration's own entry, added alongside Finance's and Education's —
    // same pattern, filtering for 'immigration' instead of 'education'.
    // Any future subscriber to ContractSigned follows this exact shape.
    {
      subscriberName: "immigration.contract_signed_case_creator",
      handler: async (event, supabase) => {
        const payload = event.payload as {
          contract_id: string;
          opportunity_id: string;
          company_id: string;
          branch_id: string;
          line_items: unknown;
          customer_name?: string;
          customer_email?: string;
          customer_phone?: string;
          assigned_to?: string;
        };

        const { error } = await supabase.schema("immigration").rpc("handle_contract_signed", {
          p_event_id: event.id,
          p_contract_id: payload.contract_id,
          p_opportunity_id: payload.opportunity_id,
          p_company_id: payload.company_id,
          p_branch_id: payload.branch_id,
          p_line_items: payload.line_items,
          p_customer_name: payload.customer_name ?? null,
          p_customer_email: payload.customer_email ?? null,
          p_customer_phone: payload.customer_phone ?? null,
          p_assigned_to: payload.assigned_to ?? null,
        });

        if (error) {
          throw new Error(`immigration.handle_contract_signed failed: ${error.message}`);
        }
      },
    },
  ],

  // Automation Center (Milestone 15) — a single generic handler,
  // automation.process_event(), registered once per event_name a Rule
  // could plausibly trigger on. Unlike ContractSigned's module-specific
  // handlers above, this ONE Postgres function serves every automation
  // Rule regardless of action_type (create_task/create_reminder/
  // send_email) — the branching lives inside that function, not here.
  // Its own idempotency check is automation.processed_events (migration
  // 083), keyed by (event_id, "automation.rule_processor"), the same
  // shape every other subscriber's own table already uses. Adding a new
  // trigger event later means adding one more key here with the same
  // three-line handler — never a change to process_event() itself for
  // that.
  LeadCreated: [automationSubscriber("automation.lead_created")],
  OpportunityStageChanged: [automationSubscriber("automation.opportunity_stage_changed")],
  OpportunityWon: [automationSubscriber("automation.opportunity_won")],
  StudentEnrolled: [automationSubscriber("automation.student_enrolled")],
  ImmigrationCaseOpened: [automationSubscriber("automation.immigration_case_opened")],
};

/**
 * Builds one automation.process_event() subscriber entry — factored out
 * since every trigger event above calls the identical RPC with only the
 * event's own fields threaded through; this is not a new dispatch
 * mechanism, just avoiding five copy-pasted 15-line handlers that differ
 * in nothing but which key they're registered under.
 */
function automationSubscriber(subscriberName: string): { subscriberName: string; handler: SubscriberHandler } {
  return {
    subscriberName,
    handler: async (event, supabase) => {
      const { error } = await supabase.schema("automation").rpc("process_event", {
        p_event_id: event.id,
        p_event_name: event.event_name,
        p_aggregate_id: event.aggregate_id,
        p_aggregate_type: event.aggregate_type,
        p_payload: event.payload,
        p_company_id: event.company_id,
        p_branch_id: event.branch_id,
        p_actor_id: event.actor_id,
      });

      if (error) {
        throw new Error(`automation.process_event failed: ${error.message}`);
      }
    },
  };
}

Deno.serve(async (_req) => {
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { db: { schema: "core" } },
  );

  const { data: events, error } = await supabase
    .from("domain_events")
    .select("id, aggregate_id, aggregate_type, event_name, payload, attempt_count, company_id, branch_id, actor_id")
    .is("dispatched_at", null)
    .or("next_retry_at.is.null,next_retry_at.lte." + new Date().toISOString())
    .order("created_at", { ascending: true })
    .limit(BATCH_SIZE);

  if (error) {
    console.error("[dispatcher] failed to read domain_events", error);
    return new Response(JSON.stringify({ success: false, error: error.message }), { status: 500 });
  }

  const results: Record<string, string> = {};

  for (const event of (events ?? []) as DomainEventRow[]) {
    const subscribers = SUBSCRIBER_REGISTRY[event.event_name];

    if (!subscribers || subscribers.length === 0) {
      // Phase 1 simplification: an event with no registered handler is left
      // pending (not marked dispatched, attempt_count untouched) rather than
      // treated as a failure — it will be picked up automatically once a
      // real handler is registered for it in a later phase. See this file's
      // header comment.
      results[event.id] = "skipped (no handler registered)";
      continue;
    }

    try {
      // Every subscriber for this event runs on every delivery attempt.
      // This is safe specifically because every handler is independently
      // idempotent (its own processed_events check) — re-running a
      // subscriber that already succeeded on a prior attempt (because a
      // DIFFERENT subscriber failed that attempt) is a guaranteed no-op,
      // never a duplicate side effect.
      for (const subscriber of subscribers) {
        await subscriber.handler(event, supabase);
      }

      await supabase
        .from("domain_events")
        .update({ dispatched_at: new Date().toISOString() })
        .eq("id", event.id);

      results[event.id] = "delivered";
    } catch (handlerError) {
      const nextAttempt = event.attempt_count + 1;
      const message = handlerError instanceof Error ? handlerError.message : String(handlerError);

      if (nextAttempt >= MAX_ATTEMPTS) {
        await supabase.from("domain_events_dead_letter").insert({
          original_event_id: event.id,
          aggregate_id: event.aggregate_id,
          event_name: event.event_name,
          payload: event.payload,
          failure_reason: message,
          attempt_count: nextAttempt,
        });

        await supabase
          .from("domain_events")
          .update({ dispatched_at: new Date().toISOString(), attempt_count: nextAttempt })
          .eq("id", event.id);

        results[event.id] = `dead-lettered after ${nextAttempt} attempts: ${message}`;
      } else {
        await supabase
          .from("domain_events")
          .update({
            attempt_count: nextAttempt,
            next_retry_at: new Date(Date.now() + RETRY_BACKOFF_MS[nextAttempt - 1]).toISOString(),
          })
          .eq("id", event.id);

        results[event.id] = `retry scheduled (attempt ${nextAttempt}): ${message}`;
      }
    }
  }

  return new Response(JSON.stringify({ success: true, processed: results }), {
    headers: { "content-type": "application/json" },
  });
});
