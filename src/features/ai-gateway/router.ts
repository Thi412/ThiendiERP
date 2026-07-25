import type { createClient } from "@/lib/supabase/server";
import type { AIProvider, RoutingDecision } from "./types";

/**
 * Routing — SRS-019 §5. A calling module names a feature; this function
 * resolves which provider/model to use. Phase 1 reads the routing table
 * from core.settings (key: "ai_routing_config") rather than hard-coding it,
 * so a provider swap for any feature is a Settings edit, not a code change
 * — the mechanism SRS-019 §5 requires, even though Phase 1 only seeds one
 * feature. Fallback chain / cost-based routing (SRS-019 §5, §7) are Phase 7
 * concerns; Phase 1's routing table shape already supports adding them
 * later without a schema change (the stored value is a JSON blob per
 * feature, not a single provider column).
 */

const PHASE_1_FALLBACK_DEFAULT: { provider: AIProvider; model: string } = {
  provider: "anthropic",
  model: "claude-3-5-haiku-20241022",
};

interface RoutingConfigEntry {
  provider: AIProvider;
  model: string;
}

export async function resolveRouting(
  supabase: Awaited<ReturnType<typeof createClient>>,
  companyId: string,
  featureName: string,
): Promise<RoutingDecision> {
  const { data: settingsRow } = await supabase
    .from("settings")
    .select("value")
    .eq("company_id", companyId)
    .eq("key", "ai_routing_config")
    .maybeSingle();

  const routingConfig = (settingsRow?.value ?? {}) as unknown as Record<
    string,
    RoutingConfigEntry
  >;
  const resolved = routingConfig[featureName] ?? PHASE_1_FALLBACK_DEFAULT;

  // Prompt Library lookup (SRS-019 §9) — Phase 1 assumes a 1:1 mapping
  // between feature_name and prompt name, which holds for the single seeded
  // feature; later phases may register multiple prompts per feature and
  // will extend this lookup, not replace it.
  const { data: promptRow, error: promptError } = await supabase
    .schema("ai")
    .from("ai_prompts")
    .select("name, version")
    .eq("name", featureName)
    .eq("status", "active")
    .maybeSingle();

  if (promptError || !promptRow) {
    throw new Error(
      `No active prompt found for feature "${featureName}". Seed one in ` +
        `ai.ai_prompts (status = 'active') before submitting this job.`,
    );
  }

  return {
    provider: resolved.provider,
    model: resolved.model,
    promptName: promptRow.name,
    promptVersion: promptRow.version,
  };
}
