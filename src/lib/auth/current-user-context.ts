import { createClient } from "@/lib/supabase/server";

/**
 * The single, shared permission-context resolution used by application
 * code (Server Actions, Route Handlers, the AI Gateway) — the TypeScript
 * mirror of the SQL functions in
 * supabase/migrations/00000000000005_current_user_context.sql.
 *
 * This does NOT replace RLS — Postgres still enforces the four-layer
 * strategy on every query regardless of what this function returns. Its
 * purpose is to give application code (which cannot itself see inside an
 * RLS policy) a single, correct place to ask "who is asking, and with what
 * scope" — e.g., to attach the right company_id to an AI Gateway job
 * (SRS-019 §8), or to decide which UI elements to render.
 *
 * Every module's server-side code should call this rather than querying
 * core.users directly and re-deriving company_id/branch_id/role itself.
 */
export interface CurrentUserContext {
  userId: string;
  companyId: string;
  branchId: string | null;
  roleId: string | null;
  roleName: string | null;
  crossBranchVisible: boolean;
}

export async function getCurrentUserContext(): Promise<CurrentUserContext | null> {
  const supabase = await createClient();

  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return null;
  }

  const { data, error } = await supabase.rpc("current_user_context", {});

  if (error) {
    throw new Error(`Failed to resolve current_user_context: ${error.message}`);
  }

  const row = data?.[0];
  if (!row) {
    // Authenticated with Supabase Auth, but the on_auth_user_created trigger
    // hasn't produced (or has produced but not yet been assigned) a usable
    // core.users row — treat as "not yet provisioned" rather than throwing,
    // since this is an expected transient state for a brand-new sign-up.
    return null;
  }

  return {
    userId: row.user_id,
    companyId: row.company_id,
    branchId: row.branch_id,
    roleId: row.role_id,
    roleName: row.role_name,
    crossBranchVisible: row.cross_branch_visible,
  };
}

/**
 * Convenience guard for Server Actions / Route Handlers that must not
 * proceed without a fully resolved context (e.g., a role/branch assigned).
 * Throws rather than silently continuing with a partial context.
 */
export async function requireCurrentUserContext(): Promise<CurrentUserContext> {
  const context = await getCurrentUserContext();

  if (!context) {
    throw new Error(
      "No resolved user context. The caller is either not authenticated, or " +
        "their core.users row has not yet been assigned a role/branch by an admin.",
    );
  }

  return context;
}
