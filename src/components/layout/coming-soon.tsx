import { EmptyState } from "@/components/ui/empty-state";

/**
 * Shared placeholder for every module whose sidebar entry exists (SRS-006
 * §6) before the module itself is built (SRS-002 §4's Dashboard-first
 * scaffolding pattern) — see components/layout/nav-items.ts for which
 * Roadmap phase actually implements each one.
 */
export function ComingSoon({ module, phase }: { module: string; phase: string }) {
  return (
    <EmptyState
      title={`${module} — coming soon`}
      description={`This module is scheduled for ${phase}. The navigation entry exists now so the app's shape is already correct.`}
    />
  );
}
