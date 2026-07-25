import { test, expect } from "@playwright/test";

/**
 * Phase 2, second slice: Opportunity -> Quotation. Builds on the same Lead
 * qualification flow as e2e/crm-lead-lifecycle.spec.ts, then exercises the
 * Quotation Create -> Send -> Accept path through the real UI.
 */
test.describe("CRM: Quotation lifecycle", () => {
  test("creating, sending, and accepting a Quotation on a fresh Opportunity", async ({ page }) => {
    const email = process.env.E2E_TEST_EMAIL!;
    const password = process.env.E2E_TEST_PASSWORD!;
    const leadName = `E2E Quotation Lead ${Date.now()}`;

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    // Create + qualify a Lead to get a fresh Opportunity.
    await page.goto("/crm/new");
    await page.getByLabel("Full name").fill(leadName);
    await page.getByLabel("Source").selectOption("google");
    await page.getByRole("button", { name: "Create Lead" }).click();
    await expect(page).toHaveURL(/\/crm\/[0-9a-f-]{36}$/);

    await page.getByRole("button", { name: "Qualify Lead" }).click();
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByText("Lead qualified")).toBeVisible();

    await page.getByRole("link", { name: `${leadName} — Opportunity` }).click();
    await expect(page).toHaveURL(/\/crm\/opportunities\/[0-9a-f-]{36}$/);

    // Create a Quotation with one line item.
    await page.getByPlaceholder("Product/service").fill("IELTS Prep Course");
    await page.getByPlaceholder("Unit price").fill("15000000");
    await page.getByRole("button", { name: "Create Quotation" }).click();
    await expect(page.getByText("Quotation created")).toBeVisible();
    await expect(page.getByText("Quotation v1")).toBeVisible();
    await expect(page.getByText("Draft")).toBeVisible();

    // Send it.
    await page.getByRole("button", { name: "Send to customer" }).click();
    await expect(page.getByText("Quotation sent")).toBeVisible();
    await expect(page.getByText("Sent", { exact: true })).toBeVisible();

    // Accept it.
    await page.getByRole("button", { name: "Mark Accepted" }).click();
    await expect(page.getByText("Quotation accepted")).toBeVisible();
    await expect(page.getByText("Accepted")).toBeVisible();

    // Accepted Quotations offer no further status action.
    await expect(page.getByRole("button", { name: "Mark Accepted" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Send to customer" })).toHaveCount(0);
  });
});
