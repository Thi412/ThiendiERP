import { test, expect, type Page } from "@playwright/test";

/**
 * Phase 2, third slice: the canonical lifecycle's endpoint — Quotation
 * Accepted -> draft Contract -> Submit -> Approve -> Send -> Signed,
 * publishing ContractSigned (verified separately against real Postgres;
 * this test exercises the real UI path, not the event payload itself).
 *
 * Needs two users, since approval requires crm.contract.approve (held by
 * Branch Manager, not Sales Consultant — a real permission gap this same
 * round's Postgres testing caught and fixed, see migration 022's comments):
 *   - E2E_TEST_EMAIL (sales_consultant): create Lead -> Qualify -> Quote ->
 *     Send -> Accept -> Submit for approval; later Send + Sign.
 *   - E2E_ADMIN_EMAIL (branch_manager): Approve.
 */
async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function signOut(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
}

test("Quotation Accepted -> Contract Submitted -> Approved -> Sent -> Signed", async ({ page }) => {
  const consultantEmail = process.env.E2E_TEST_EMAIL!;
  const consultantPassword = process.env.E2E_TEST_PASSWORD!;
  const adminEmail = process.env.E2E_ADMIN_EMAIL!;
  const adminPassword = process.env.E2E_ADMIN_PASSWORD!;
  const leadName = `E2E Contract Lead ${Date.now()}`;

  // --- As the Sales Consultant: Lead -> Qualify -> Quote -> Send -> Accept -> Submit for approval ---
  await signIn(page, consultantEmail, consultantPassword);

  await page.goto("/crm/new");
  await page.getByLabel("Full name").fill(leadName);
  await page.getByLabel("Source").selectOption("referral");
  await page.getByRole("button", { name: "Create Lead" }).click();
  await expect(page).toHaveURL(/\/crm\/[0-9a-f-]{36}$/);

  await page.getByRole("button", { name: "Qualify Lead" }).click();
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText("Lead qualified")).toBeVisible();

  await page.getByRole("link", { name: `${leadName} — Opportunity` }).click();
  const opportunityUrl = page.url();

  await page.getByPlaceholder("Product/service").fill("Canada Study Permit Service Fee");
  await page.getByPlaceholder("Unit price").fill("20000000");
  await page.getByRole("button", { name: "Create Quotation" }).click();
  await expect(page.getByText("Quotation created")).toBeVisible();

  await page.getByRole("button", { name: "Send to customer" }).click();
  await expect(page.getByText("Quotation sent")).toBeVisible();

  await page.getByRole("button", { name: "Mark Accepted" }).click();
  await expect(page.getByText("Quotation accepted")).toBeVisible();

  // Accepting the Quotation upserted a draft Contract — reload to see it.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Contract" })).toBeVisible();
  await expect(page.getByText("Draft")).toBeVisible();

  await page.getByRole("button", { name: "Submit for approval" }).click();
  await expect(page.getByText("Submitted for approval")).toBeVisible();
  await expect(page.getByText("Pending Approval")).toBeVisible();

  // The consultant has no crm.contract.approve — no Approve button offered.
  await expect(page.getByRole("button", { name: "Approve" })).toHaveCount(0);

  await signOut(page);

  // --- As the Branch Manager: Approve ---
  await signIn(page, adminEmail, adminPassword);
  await page.goto(opportunityUrl);
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Contract approved")).toBeVisible();
  await expect(page.getByText("Approved", { exact: true })).toBeVisible();
  await signOut(page);

  // --- Back as the Sales Consultant: Send -> Sign ---
  await signIn(page, consultantEmail, consultantPassword);
  await page.goto(opportunityUrl);

  await page.getByRole("button", { name: "Send to customer" }).click();
  await expect(page.getByText("Contract sent")).toBeVisible();

  await page.getByRole("button", { name: "Mark Signed" }).click();
  await page.getByLabel("Customer's signed name").fill(leadName);
  await page.getByRole("button", { name: "Confirm Signature" }).click();

  await expect(page.getByText("Contract signed")).toBeVisible();
  await expect(page.getByText("Signed", { exact: true })).toBeVisible();
  await expect(page.getByText(new RegExp(`Signed by ${leadName}`))).toBeVisible();

  // A signed Contract offers no further status action.
  await expect(page.getByRole("button", { name: "Mark Signed" })).toHaveCount(0);
});
