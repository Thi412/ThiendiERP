"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireCurrentUserContext } from "@/lib/auth/current-user-context";
import type { Json } from "@/types/database";
import type { SettingsActionResult } from "./actions";

/**
 * AI Routing config — SRS-024 §8 (AI Gateway Administration), the
 * database-backed Settings half of what SRS-019 §5's router.ts reads at
 * request time. Stored as a single JSON blob in core.settings (key:
 * "ai_routing_config") — this feature is deliberately thin (raw JSON
 * textarea, not a per-feature form) since the full AI Gateway
 * administration screen (provider capability matrix, budgets, prompt
 * library) remains future work; this round only proves the config path
 * from Settings UI to what the Gateway actually reads is real.
 */

export async function getAIRoutingConfig(): Promise<Record<string, unknown>> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("settings")
    .select("value")
    .eq("key", "ai_routing_config")
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load AI routing config: ${error.message}`);
  }

  return (data?.value as Record<string, unknown>) ?? {};
}

export async function updateAIRoutingConfig(
  _prevState: SettingsActionResult | null,
  formData: FormData,
): Promise<SettingsActionResult> {
  const raw = formData.get("configJson") as string;

  let parsedJson: Record<string, unknown>;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    return { success: false, error: "Invalid JSON — check the syntax and try again." };
  }

  const context = await requireCurrentUserContext();
  const supabase = await createClient();

  // Upsert — migration 041 added the missing INSERT policy after testing
  // revealed no row exists for a company until the first time someone
  // configures this; an UPDATE-only call would previously have silently
  // affected zero rows.
  const { error } = await supabase
    .from("settings")
    .upsert(
      { company_id: context.companyId, key: "ai_routing_config", value: parsedJson as unknown as Json },
      { onConflict: "company_id,key" },
    );

  if (error) {
    return { success: false, error: "Could not save AI routing config. You may not have permission." };
  }

  revalidatePath("/settings/ai-routing");
  return { success: true };
}
