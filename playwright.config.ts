import { defineConfig, devices } from "@playwright/test";

/**
 * E2E test config — Phase 1 Workstream F.
 *
 * These tests exercise real HTTP behavior (redirects, form submission,
 * session cookies) against a running app + a running Supabase backend —
 * unlike vitest.config.mts's unit tests, which deliberately avoid any real
 * network/database dependency. This split (fast/pure in vitest, real/slow
 * in Playwright) mirrors the Phase 1 Implementation Plan's own distinction
 * between "prove the mechanism" (unit-testable logic) and "prove the
 * end-to-end chain" (Definition of Done, §1).
 *
 * Requires a running Supabase backend (`supabase start`, which needs
 * Docker) and a seeded test user — see e2e/global-setup.ts and
 * .github/workflows/ci.yml's "e2e" job for how CI provides both. These
 * tests are NOT run as part of `pnpm test` (that's vitest only); run them
 * explicitly with `pnpm test:e2e` once the prerequisites above are met.
 */
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "pnpm build && pnpm start",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
