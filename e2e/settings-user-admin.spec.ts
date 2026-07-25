import { test, expect } from "@playwright/test";

/**
 * Workstream I, first slice: the admin UI that replaces "assign a role via
 * the SQL editor" (previously the only path, per this repo's own README
 * until this round). Exercises core.assign_user_role() (migration 010)
 * through the real UI, with a real permission gate
 * (core.users.manage, held by the branch_manager role here).
 */
test.describe("Settings: user role/branch administration", () => {
  test("a Branch Manager can assign a role and branch to an unassigned user", async ({ page }) => {
    const adminEmail = process.env.E2E_ADMIN_EMAIL!;
    const adminPassword = process.env.E2E_ADMIN_PASSWORD!;
    const targetEmail = process.env.E2E_SETTINGS_TARGET_EMAIL!;

    await page.goto("/login");
    await page.getByLabel("Email").fill(adminEmail);
    await page.getByLabel("Password").fill(adminPassword);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();

    const targetRow = page.getByRole("row", { name: new RegExp(targetEmail) });
    await expect(targetRow.getByText("Unassigned")).toHaveCount(2); // role + branch both unassigned

    await targetRow.getByRole("link", { name: targetEmail }).click();
    await expect(page).toHaveURL(/\/settings\/users\/[0-9a-f-]{36}$/);

    await page.getByLabel("Role").selectOption({ label: "Teacher" });
    await page.getByLabel("Branch").selectOption({ index: 1 });
    await page.getByRole("button", { name: "Save" }).click();

    await expect(page.getByText("Saved")).toBeVisible();

    await page.goto("/settings");
    const updatedRow = page.getByRole("row", { name: new RegExp(targetEmail) });
    await expect(updatedRow.getByText("Teacher")).toBeVisible();
    await expect(updatedRow.getByText("Unassigned")).toHaveCount(0);
  });

  test("a user without core.users.manage sees the no-access message, not the user list", async ({
    page,
  }) => {
    const email = process.env.E2E_TEST_EMAIL!; // sales_consultant — no core.users.manage
    const password = process.env.E2E_TEST_PASSWORD!;

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.goto("/settings");
    await expect(page.getByText("No access")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Users" })).toHaveCount(0);
  });
});
