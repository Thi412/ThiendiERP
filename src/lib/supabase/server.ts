import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";

/**
 * Server-side Supabase client for use in Server Components, Server Actions,
 * and Route Handlers. Still uses the anon key and still runs under RLS —
 * this is NOT the privileged client. See service-role.ts for the one
 * exception, which is intentionally hard to reach by accident (see
 * .eslintrc.json's no-restricted-imports rule).
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database, "core">(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      db: { schema: "core" },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component with no writable cookie store.
            // Session refresh is instead handled by middleware.ts on every
            // request — safe to ignore here.
          }
        },
      },
    },
  );
}
