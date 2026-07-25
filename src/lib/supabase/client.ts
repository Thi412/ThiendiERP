import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database";

/**
 * Browser-side Supabase client. Uses the anon key only — every read/write
 * made through this client is subject to Row Level Security (the canonical
 * four-layer strategy, PROJECT_DOCUMENTATION.md §9). It never has elevated
 * privileges, by design.
 */
export function createClient() {
  // Default schema is "core" (our primary business schema) rather than
  // Supabase's default "public" — see SYSTEM_ARCHITECTURE.md §6.3. Querying
  // the "ai" or "audit" schemas from client code requires an explicit
  // `.schema("ai")` / `.schema("audit")` call, which is intentional: it
  // makes a cross-schema read visible and greppable in code review.
  return createBrowserClient<Database, "core">(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { db: { schema: "core" } },
  );
}
