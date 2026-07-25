import { redirect } from "next/navigation";

/**
 * Middleware (src/middleware.ts) guarantees only an authenticated user ever
 * reaches "/" (unauthenticated requests are redirected to /login before
 * this page renders) — so the only job left here is to send them on to
 * the actual landing page. The full Dashboard experience (SRS-023) is a
 * later phase; /dashboard is currently the Workstream C proof-of-chain
 * page (see (app)/dashboard/page.tsx).
 */
export default function RootPage() {
  redirect("/dashboard");
}
