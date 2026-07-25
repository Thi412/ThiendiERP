import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Provisions every test user the E2E suite depends on, using the
 * service-role client (the one deliberate exception documented in
 * lib/supabase/service-role.ts — test setup is exactly the kind of
 * "trusted server-side admin script" that comment calls out).
 *
 * Four users:
 *   - E2E_TEST_EMAIL: fully provisioned as sales_consultant, used to test
 *     the "resolved context" path (Definition of Done items 1, 3) and the
 *     CRM Lead lifecycle (crm.lead.* permissions).
 *   - E2E_ADMIN_EMAIL: fully provisioned as branch_manager (holds
 *     core.users.manage), used to test the Settings/user-administration
 *     screen (Workstream I).
 *   - E2E_CEO_EMAIL (optional): fully provisioned as ceo, used to test the
 *     rest of SRS-024 (Branch CRUD, Roles matrix, AI routing, Event Bus
 *     DLQ) — all gated to CEO/Super Admin only, which branch_manager does
 *     not hold. If unset, those specific tests skip rather than fail.
 *   - A deliberately UNassigned user, fresh every run, to test the
 *     "pending assignment" screen.
 *   - A second deliberately-unassigned user, also fresh every run, used
 *     ONLY as the *target* of the Settings E2E test's role assignment —
 *     kept separate from the "pending assignment" user above so the two
 *     tests can run in parallel (playwright.config.ts's fullyParallel)
 *     without one test's mutation racing the other's assertion.
 *
 * Requires env vars: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 * E2E_TEST_EMAIL, E2E_TEST_PASSWORD, E2E_ADMIN_EMAIL — see
 * .github/workflows/ci.yml's "e2e" job for how CI supplies these against a
 * local `supabase start` instance.
 */
export default async function globalSetup() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const testEmail = process.env.E2E_TEST_EMAIL;
  const testPassword = process.env.E2E_TEST_PASSWORD;
  const adminEmail = process.env.E2E_ADMIN_EMAIL;

  if (!url || !serviceRoleKey || !testEmail || !testPassword || !adminEmail) {
    throw new Error(
      "E2E global setup requires NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, " +
        "E2E_TEST_EMAIL, E2E_TEST_PASSWORD, and E2E_ADMIN_EMAIL to be set.",
    );
  }

  const admin = createClient<Database, "core">(url, serviceRoleKey, { db: { schema: "core" } });

  async function ensureAuthUser(email: string, password: string): Promise<string> {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (!error) {
      return data.user!.id;
    }

    if (error.message.includes("already been registered")) {
      const { data: list } = await admin.auth.admin.listUsers();
      const existing = list.users.find((u) => u.email === email);
      if (!existing) throw new Error(`Could not find existing test user ${email}`);
      return existing.id;
    }

    throw error;
  }

  async function provisionWithRole(
    supabase: SupabaseClient<Database, "core">,
    authUserId: string,
    roleName: string,
  ): Promise<void> {
    // Give the on_auth_user_created trigger (migration 002) a moment to run.
    await new Promise((resolve) => setTimeout(resolve, 500));

    const { data: role } = await supabase.from("roles").select("id").eq("name", roleName).single();
    const { data: branch } = await supabase.from("branches").select("id").limit(1).single();

    if (!role || !branch) {
      throw new Error(
        "Expected seed data (a role and a branch) not found — has " +
          "`supabase db reset` (migrations + seed.sql) been run against this instance?",
      );
    }

    const { error: updateError } = await supabase
      .from("users")
      .update({ role_id: role.id, branch_id: branch.id, status: "active" })
      .eq("auth_id", authUserId);

    if (updateError) {
      throw new Error(`Failed to provision test user (role ${roleName}): ${updateError.message}`);
    }
  }

  // --- Fully provisioned Sales Consultant ---
  const testUserId = await ensureAuthUser(testEmail, testPassword);
  await provisionWithRole(admin, testUserId, "sales_consultant");

  // --- Fully provisioned Branch Manager (holds core.users.manage) ---
  const adminUserId = await ensureAuthUser(adminEmail, testPassword);
  await provisionWithRole(admin, adminUserId, "branch_manager");

  // --- Fully provisioned CEO (holds core.branches.manage,
  // core.roles.manage, core.event_bus.manage — migration 039 seeds these
  // only to ceo/super_admin, not branch_manager) ---
  const ceoEmail = process.env.E2E_CEO_EMAIL;
  if (ceoEmail) {
    const ceoUserId = await ensureAuthUser(ceoEmail, testPassword);
    await provisionWithRole(admin, ceoUserId, "ceo");
    process.env.E2E_CEO_PASSWORD = testPassword;
  }

  // --- Deliberately UNassigned user, fresh every run: "pending assignment" test ---
  const unassignedEmail = `e2e-unassigned-${Date.now()}@thiendi.dev`;
  await ensureAuthUser(unassignedEmail, testPassword);

  // --- A second, separate fresh-and-unassigned user: Settings assignment target ---
  const settingsTargetEmail = `e2e-settings-target-${Date.now()}@thiendi.dev`;
  await ensureAuthUser(settingsTargetEmail, testPassword);

  // Playwright tests read these back via process.env within the test files.
  process.env.E2E_ADMIN_PASSWORD = testPassword;
  process.env.E2E_UNASSIGNED_EMAIL = unassignedEmail;
  process.env.E2E_UNASSIGNED_PASSWORD = testPassword;
  process.env.E2E_SETTINGS_TARGET_EMAIL = settingsTargetEmail;
}
