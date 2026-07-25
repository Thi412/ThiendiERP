import { test, expect } from "@playwright/test";

/**
 * Definition of Done item 1: "log in with email/password, get routed
 * through RBAC, and see a role-appropriate empty-state shell." This is the
 * single most important E2E test in Phase 1 — it's the one thing the
 * entire Implementation Plan is building toward.
 */
test.describe("Authenticated flow", () => {
  test("logging in with a fully-provisioned user reaches the Dashboard with resolved role/permissions", async ({
    page,
  }) => {
    const email = process.env.E2E_TEST_EMAIL!;
    const password = process.env.E2E_TEST_PASSWORD!;

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/dashboard$/);

    // The Header (SRS-006 §7) shows email + resolved role — proves
    // current_user_context() actually resolved, not just that auth succeeded.
    await expect(page.getByText(email)).toBeVisible();
    await expect(page.getByText("Sales Consultant")).toBeVisible();

    // The Sidebar (SRS-006 §6) lists every module, proving the full shell
    // rendered, not a stripped-down fallback.
    await expect(page.getByRole("link", { name: "CRM" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
  });

  test("logging in with an unassigned user sees the pending-assignment screen, not a redirect loop", async ({
    page,
  }) => {
    const email = process.env.E2E_UNASSIGNED_EMAIL!;
    const password = process.env.E2E_UNASSIGNED_PASSWORD!;

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();

    // (app)/layout.tsx renders this in-place at /dashboard — it must NOT
    // bounce back to /login (that would be the redirect loop this test
    // guards against).
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText("Account pending assignment")).toBeVisible();
  });

  test("signing out returns to /login and re-protects the dashboard", async ({ page }) => {
    const email = process.env.E2E_TEST_EMAIL!;
    const password = process.env.E2E_TEST_PASSWORD!;

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("Ctrl+K opens the Command Palette and can navigate to a module", async ({ page }) => {
    const email = process.env.E2E_TEST_EMAIL!;
    const password = process.env.E2E_TEST_PASSWORD!;

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.keyboard.press("Control+k");
    await expect(page.getByPlaceholder("Type a command or search...")).toBeVisible();

    await page.getByText("Open Settings").click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByText("Settings — coming soon")).toBeVisible();
  });
});
