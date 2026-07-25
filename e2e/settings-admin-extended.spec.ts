import { test, expect } from "@playwright/test";

/**
 * The rest of SRS-024, exercised through the real UI: Branch CRUD and the
 * Role/Permission matrix. Both are gated to CEO/Super Admin only
 * (migration 039) — the Branch Manager test user used elsewhere in this
 * suite does NOT hold these permissions, so a dedicated CEO test user is
 * required (e2e/global-setup.ts, `E2E_CEO_EMAIL`). If that env var isn't
 * set, these tests are skipped rather than failing CI for an optional
 * fixture.
 */
test.describe("Settings: Branches and Roles & Permissions", () => {
  test.skip(!process.env.E2E_CEO_EMAIL, "E2E_CEO_EMAIL not configured");

  test("a CEO can add a Branch and see it in the list", async ({ page }) => {
    const email = process.env.E2E_CEO_EMAIL!;
    const password = process.env.E2E_CEO_PASSWORD!;
    const branchName = `E2E Branch ${Date.now()}`;

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.goto("/settings/branches");
    await expect(page.getByRole("heading", { name: "Branches" })).toBeVisible();

    await page.getByLabel("Name").fill(branchName);
    await page.getByRole("button", { name: "Add Branch" }).click();

    await expect(page.getByText(branchName)).toBeVisible();
  });

  test("a CEO can grant and revoke a permission in the Roles matrix", async ({ page }) => {
    const email = process.env.E2E_CEO_EMAIL!;
    const password = process.env.E2E_CEO_PASSWORD!;

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.goto("/settings/roles");
    await expect(page.getByRole("heading", { name: "Roles & Permissions" })).toBeVisible();

    // Toggle the first visible checkbox on and back off — this exercises
    // the real INSERT/DELETE round trip against core.role_permissions,
    // not just that the page renders.
    const firstCheckbox = page.locator('input[type="checkbox"]').first();
    const initialState = await firstCheckbox.isChecked();

    await firstCheckbox.click();
    await page.waitForTimeout(500); // allow the Server Action round trip to settle
    await expect(firstCheckbox).toBeChecked({ checked: !initialState });

    await firstCheckbox.click();
    await page.waitForTimeout(500);
    await expect(firstCheckbox).toBeChecked({ checked: initialState });
  });
});
