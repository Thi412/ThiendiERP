import { test, expect } from "@playwright/test";

/**
 * SRS-011 (amended): the Opportunity Pipeline Board. Exercises stage
 * transitions and the Won/Lost actions through the real UI, on two fresh
 * Opportunities so the two paths (Won and Lost) don't interfere.
 */
test.describe("CRM: Opportunity Pipeline Board", () => {
  test("a fresh Opportunity can move stages and be marked Won", async ({ page }) => {
    const email = process.env.E2E_TEST_EMAIL!;
    const password = process.env.E2E_TEST_PASSWORD!;
    const leadName = `E2E Pipeline Won ${Date.now()}`;

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.goto("/crm/new");
    await page.getByLabel("Full name").fill(leadName);
    await page.getByLabel("Source").selectOption("walk_in");
    await page.getByRole("button", { name: "Create Lead" }).click();
    await page.getByRole("button", { name: "Qualify Lead" }).click();
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByText("Lead qualified")).toBeVisible();

    await page.goto("/crm/pipeline");
    const card = page.locator("a", { hasText: `${leadName} — Opportunity` }).locator("..").locator("..");

    await card.getByRole("combobox").selectOption("proposal");
    await expect(page.getByText("Stage updated")).toBeVisible();

    await card.getByRole("button", { name: "Won" }).click();
    await expect(page.getByText("Marked Won")).toBeVisible();

    // A Won card no longer offers stage/Won/Lost controls.
    await expect(card.getByRole("combobox")).toHaveCount(0);
  });

  test("a fresh Opportunity can be marked Lost with a reason", async ({ page }) => {
    const email = process.env.E2E_TEST_EMAIL!;
    const password = process.env.E2E_TEST_PASSWORD!;
    const leadName = `E2E Pipeline Lost ${Date.now()}`;

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.goto("/crm/new");
    await page.getByLabel("Full name").fill(leadName);
    await page.getByLabel("Source").selectOption("walk_in");
    await page.getByRole("button", { name: "Create Lead" }).click();
    await page.getByRole("button", { name: "Qualify Lead" }).click();
    await page.getByRole("button", { name: "Confirm" }).click();

    await page.goto("/crm/pipeline");
    const card = page.locator("a", { hasText: `${leadName} — Opportunity` }).locator("..").locator("..");

    await card.getByRole("button", { name: "Lost" }).click();
    await card.getByPlaceholder("Reason this was lost...").fill("Budget fell through.");
    await card.getByRole("button", { name: "Confirm" }).click();

    await expect(page.getByText("Marked Lost")).toBeVisible();
  });
});
