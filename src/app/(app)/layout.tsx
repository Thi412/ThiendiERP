import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserContext } from "@/lib/auth/current-user-context";
import { getCurrentUserPermissions } from "@/lib/auth/permissions";
import { signOut } from "@/lib/auth/actions";
import { AppShell } from "@/components/layout/app-shell";
import { NAV_ITEMS } from "@/components/layout/nav-items";

/**
 * Protected route shell — Phase 1 Workstreams C + E.
 *
 * Everything under (app) requires:
 *   1. A valid Supabase Auth session (else -> /login), AND
 *   2. A core.users row that has actually been assigned a role + branch by
 *      an admin (else -> a "pending assignment" holding screen, not a
 *      redirect loop — signing up successfully does not mean you can see
 *      anything yet; see SRS-004 §4 / migration 002's on_auth_user_created
 *      trigger, which deliberately leaves role_id/branch_id null).
 *
 * Once both are true, this Server Component resolves everything the shell
 * needs ONCE (auth user, role/branch context, unread notification count)
 * and hands plain data down to <AppShell>, which owns only UI state
 * (command palette open/closed) — data-fetching and UI state stay cleanly
 * separated per CODING_STANDARDS.md's React rules.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    redirect("/login");
  }

  const context = await getCurrentUserContext();

  if (!context) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
        <h1 className="text-h2">Account pending assignment</h1>
        <p className="max-w-md text-body text-neutral-700">
          Your account was created, but an administrator hasn&apos;t assigned
          your role and branch yet. Ask a Branch Manager, HR, or your CEO to
          complete this before you can continue.
        </p>
        <form action={signOut}>
          <button type="submit" className="text-small text-primary underline">
            Sign out
          </button>
        </form>
      </main>
    );
  }

  const { count: unreadNotifications } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", context.userId)
    .eq("status", "pending");

  // RBAC navigation audit — the sidebar previously rendered every
  // NAV_ITEMS entry unconditionally, regardless of the caller's actual
  // permissions (RLS still protected the underlying data either way, but
  // a role with none of the relevant permissions saw a full menu of
  // links to pages that would only ever show "No access" or a silently
  // empty list). Computed once, here, server-side — never sent to the
  // client as a raw permission list, only as the already-filtered menu.
  const permissions = await getCurrentUserPermissions();
  const visibleNavItems = NAV_ITEMS.filter(
    (item) => !item.requiredPermission || permissions.includes(item.requiredPermission),
  );

  return (
    <AppShell
      email={authUser.email ?? ""}
      roleName={context.roleName}
      unreadNotifications={unreadNotifications ?? 0}
      navItems={visibleNavItems}
    >
      {children}
    </AppShell>
  );
}
