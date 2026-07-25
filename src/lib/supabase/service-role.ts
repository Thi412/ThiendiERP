import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * SERVICE-ROLE CLIENT — BYPASSES ROW LEVEL SECURITY ENTIRELY.
 *
 * Per SYSTEM_ARCHITECTURE.md §6 (Module Responsibility Boundaries) and §9
 * (canonical RLS strategy), almost nothing in this codebase should ever use
 * this client. It exists only for:
 *   1. The Event Bus dispatcher (Workstream H) — it must be able to read
 *      domain_events across all tenants to deliver them.
 *   2. The AI Gateway's own internal bookkeeping tables (ai_jobs/ai_logs/
 *      ai_usage) — NOT for reading business data on a user's behalf (the AI
 *      Gateway's actual data access still goes through the requesting
 *      user's own context — see SRS-019 §8).
 *   3. Trusted server-side admin scripts (e.g., seeding).
 *
 * .eslintrc.json's no-restricted-imports rule prevents this file from being
 * imported into any feature/UI module by accident. If you find yourself
 * needing this client to "make an RLS error go away," that is almost always
 * a sign the RLS policy or the current_user_context resolution is wrong —
 * fix that instead of reaching for this file.
 */
export function createServiceRoleClient() {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is not set. This client must never be used " +
        "in a context where that key isn't deliberately, securely configured.",
    );
  }

  return createSupabaseClient<Database, "core">(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
      db: { schema: "core" },
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  );
}
