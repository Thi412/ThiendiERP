import { createClient } from "@/lib/supabase/server";
import { requireCurrentUserContext } from "@/lib/auth/current-user-context";
import type { Json } from "@/types/database";
import { resolveRouting } from "./router";
import { renderPrompt } from "./prompt-template";
import { anthropicAdapter } from "./providers/anthropic";
import type { AIJobRecord, AIProviderAdapter, SubmitAIJobInput } from "./types";

/**
 * AI Gateway core service — SRS-019. This is the ONLY place in the codebase
 * that: (a) resolves routing, (b) calls a provider adapter, (c) writes
 * ai_jobs/ai_logs/ai_usage. Every feature module (CRM's Lead Scoring in
 * Phase 2, etc.) calls submitAIJob()/getAIJob() — never a provider adapter
 * directly, and never writes to the ai.* schema itself (module ownership
 * boundary, SYSTEM_ARCHITECTURE.md §6.1).
 *
 * Permission model (SRS-019 §8): every call here runs under the requesting
 * user's own Supabase session (via lib/supabase/server.ts's cookie-based
 * client), so RLS enforces exactly the same visibility a human at the
 * keyboard would have. There is no privileged bypass in this file.
 */

const PROVIDER_ADAPTERS: Record<string, AIProviderAdapter> = {
  anthropic: anthropicAdapter,
  // openai: openAiAdapter,   — add in a later phase; router.ts's
  // fallback-chain design (SRS-019 §5) does not require a code change here
  // beyond registering the new adapter.
  // gemini: geminiAdapter,
};

const MAX_RETRY_ATTEMPTS = 3;
const RETRY_BACKOFF_MS = [1000, 4000, 16000]; // SRS-019 §11

function isTransientError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /timeout|429|5\d\d|network/i.test(message);
}

async function callProviderWithRetry(
  adapter: AIProviderAdapter,
  args: { model: string; prompt: string },
): Promise<{ text: string; inputTokens: number; outputTokens: number }> {
  let lastError: unknown;

  for (let attempt = 0; attempt < MAX_RETRY_ATTEMPTS; attempt++) {
    try {
      return await adapter.call(args);
    } catch (error) {
      lastError = error;

      if (!isTransientError(error) || attempt === MAX_RETRY_ATTEMPTS - 1) {
        throw error;
      }

      await new Promise((resolve) => setTimeout(resolve, RETRY_BACKOFF_MS[attempt]));
    }
  }

  throw lastError;
}

export async function submitAIJob(input: SubmitAIJobInput): Promise<AIJobRecord> {
  const context = await requireCurrentUserContext();
  const supabase = await createClient();

  const { data: agent } = input.agentName
    ? await supabase
        .schema("ai")
        .from("ai_agents")
        .select("id")
        .eq("name", input.agentName)
        .maybeSingle()
    : { data: null };

  const { data: job, error: insertError } = await supabase
    .schema("ai")
    .from("ai_jobs")
    .insert({
      feature_name: input.featureName,
      agent_id: agent?.id ?? null,
      requested_by: context.userId,
      company_id: context.companyId,
      status: "running",
      input: input.input as unknown as Json,
      started_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (insertError || !job) {
    throw new Error(`Failed to create AI job: ${insertError?.message}`);
  }

  const startedAt = Date.now();

  try {
    const routing = await resolveRouting(supabase, context.companyId, input.featureName);
    const adapter = PROVIDER_ADAPTERS[routing.provider];

    if (!adapter) {
      throw new Error(
        `No provider adapter registered for "${routing.provider}". ` +
          `Registered adapters: ${Object.keys(PROVIDER_ADAPTERS).join(", ")}.`,
      );
    }

    const { data: promptRow } = await supabase
      .schema("ai")
      .from("ai_prompts")
      .select("content")
      .eq("name", routing.promptName)
      .eq("version", routing.promptVersion)
      .single();

    const prompt = renderPrompt(promptRow!.content, input.input);

    const result = await callProviderWithRetry(adapter, { model: routing.model, prompt });
    const latencyMs = Date.now() - startedAt;

    // Rough placeholder cost model for Phase 1 — real per-provider/per-model
    // pricing tables are a Settings/AI Gateway administration concern
    // (SRS-024 §8), not hard-coded arithmetic here long-term.
    const costUsd = (result.inputTokens / 1000) * 0.001 + (result.outputTokens / 1000) * 0.005;

    const { data: completedJob, error: updateError } = await supabase
      .schema("ai")
      .from("ai_jobs")
      .update({
        status: "completed",
        output: { text: result.text },
        provider: routing.provider,
        model: routing.model,
        prompt_name: routing.promptName,
        prompt_version: routing.promptVersion,
        completed_at: new Date().toISOString(),
      })
      .eq("id", job.id)
      .select()
      .single();

    if (updateError || !completedJob) {
      throw new Error(`Failed to mark AI job completed: ${updateError?.message}`);
    }

    await supabase.schema("ai").from("ai_logs").insert({
      job_id: job.id,
      input_tokens: result.inputTokens,
      output_tokens: result.outputTokens,
      cost_usd: costUsd,
      latency_ms: latencyMs,
      success: true,
    });

    await supabase.schema("ai").from("ai_usage").insert({
      job_id: job.id,
      company_id: context.companyId,
      branch_id: context.branchId,
      module: input.featureName.split(".")[0] ?? "core",
      user_id: context.userId,
      cost_usd: costUsd,
      tokens_used: result.inputTokens + result.outputTokens,
    });

    return toAIJobRecord(completedJob);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    const { data: failedJob } = await supabase
      .schema("ai")
      .from("ai_jobs")
      .update({
        status: "failed",
        error_message: errorMessage,
        completed_at: new Date().toISOString(),
      })
      .eq("id", job.id)
      .select()
      .single();

    await supabase.schema("ai").from("ai_logs").insert({
      job_id: job.id,
      success: false,
      error_message: errorMessage,
      latency_ms: Date.now() - startedAt,
    });

    return toAIJobRecord(failedJob ?? job);
  }
}

export async function getAIJob(jobId: string): Promise<AIJobRecord | null> {
  const supabase = await createClient();

  const { data: job, error } = await supabase
    .schema("ai")
    .from("ai_jobs")
    .select()
    .eq("id", jobId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch AI job ${jobId}: ${error.message}`);
  }

  return job ? toAIJobRecord(job) : null;
}

function toAIJobRecord(row: {
  id: string;
  feature_name: string;
  status: string;
  input: unknown;
  output: unknown;
  error_message: string | null;
  provider: string | null;
  model: string | null;
  prompt_name: string | null;
  prompt_version: number | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
}): AIJobRecord {
  return {
    id: row.id,
    featureName: row.feature_name,
    status: row.status as AIJobRecord["status"],
    input: row.input as Record<string, unknown>,
    output: row.output as Record<string, unknown> | null,
    errorMessage: row.error_message,
    provider: row.provider,
    model: row.model,
    promptName: row.prompt_name,
    promptVersion: row.prompt_version,
    createdAt: row.created_at,
    startedAt: row.started_at,
    completedAt: row.completed_at,
  };
}
