import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

/**
 * Unit test config (Phase 1 Workstream F). Deliberately scoped to pure,
 * fast, dependency-free logic — Zod schemas, template rendering, class-name
 * merging. Anything that needs a real database or a real Supabase Auth
 * session belongs in the Playwright E2E suite (playwright.config.ts), not
 * here — see that file's header comment for why the split exists.
 */
export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    exclude: ["e2e/**"],
  },
});
