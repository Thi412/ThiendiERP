import { test, expect } from "@playwright/test";

/**
 * Phase 2, first slice: exercises the canonical Lead -> Opportunity
 * transition (PROJECT_DOCUMENTATION.md §7.2) through the real UI, not just
 * the SQL-level verification already done against a local Postgres
 * instance during development. Requires the same provisioned test user as
 * e2e/authenticated-flow.spec.ts (global-setup.ts), which holds
 * crm.lead.create/view/qualify via the sales_consultant role seed
 * (migration 015).
 */
test.describe("CRM: Lead qualifies into an Opportunity", () => {
  test("creating and qualifying a Lead creates exactly one Opportunity, visible on the Lead's page", async ({
    page,
  }) => {
    const email = process.env.E2E_TEST_EMAIL!;
    const password = process.env.E2E_TEST_PASSWORD!;
    const leadName = `E2E Test Lead ${Date.now()}`;

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.goto("/crm");
    await page.getByRole("link", { name: "New Lead" }).click();
    await expect(page).toHaveURL(/\/crm\/new$/);

    await page.getByLabel("Full name").fill(leadName);
    await page.getByLabel("Source").selectOption("facebook");
    await page.getByRole("button", { name: "Create Lead" }).click();

    // createLead() redirects straight to the new Lead's detail page.
    await expect(page).toHaveURL(/\/crm\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { name: leadName })).toBeVisible();
    await expect(page.getByText("New")).toBeVisible();

    await page.getByRole("button", { name: "Qualify Lead" }).click();
    await page.getByRole("button", { name: "Confirm" }).click();

    await expect(page.getByText("Lead qualified")).toBeVisible();
    await expect(page.getByText("Qualified")).toBeVisible();
    await expect(page.getByText(`${leadName} — Opportunity`)).toBeVisible();

    // The Qualify button must be gone now — re-qualifying isn't offered,
    // matching crm.qualify_lead()'s own status-guard (migration 014).
    await expect(page.getByRole("button", { name: "Qualify Lead" })).toHaveCount(0);

    // Back on the list, the same Lead shows as Qualified.
    await page.goto("/crm");
    const row = page.getByRole("row", { name: new RegExp(leadName) });
    await expect(row.getByText("Qualified")).toBeVisible();
  });
});
