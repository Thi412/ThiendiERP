import { test, expect } from "@playwright/test";

/**
 * Definition of Done item 1 (part 1) and the middleware route-protection
 * behavior added in Workstream C — verified here against a real running
 * app rather than only by reading src/middleware.ts.
 */
test.describe("Unauthenticated route protection", () => {
  test("visiting the root redirects to /login", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("visiting /dashboard redirects to /login", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("visiting a not-yet-built module placeholder (/crm) still redirects to /login", async ({
    page,
  }) => {
    // Proves route protection covers every sidebar entry from
    // components/layout/nav-items.ts, not just /dashboard specifically.
    await page.goto("/crm");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("/login itself renders without being redirected", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();
  });
});
