/**
 * AI Gateway skeleton types — SRS-019, Phase 1 Implementation Plan
 * Workstream G. Phase 1 proves the mechanism (routing, logging, permission
 * context, retry) with exactly one seeded feature (`core.test_echo`) and one
 * provider. Every later phase's AI feature (crm.lead_scoring, etc.) is a new
 * feature_name + prompt, not a new mechanism.
 */

export type AIProvider = "anthropic" | "openai" | "gemini";

export interface SubmitAIJobInput {
  /** e.g. "core.test_echo" in Phase 1, "crm.lead_scoring" from Phase 2 onward. */
  featureName: string;
  /** Free-form input payload for the prompt template. */
  input: Record<string, unknown>;
  /** Optional — which named AI Agent persona (SRS-003) this job is acting as, if any. */
  agentName?: string;
}

export type AIJobStatus = "queued" | "running" | "completed" | "failed" | "cancelled";

export interface AIJobRecord {
  id: string;
  featureName: string;
  status: AIJobStatus;
  input: Record<string, unknown>;
  output: Record<string, unknown> | null;
  errorMessage: string | null;
  provider: string | null;
  model: string | null;
  promptName: string | null;
  promptVersion: number | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

export interface RoutingDecision {
  provider: AIProvider;
  model: string;
  promptName: string;
  promptVersion: number;
}

/**
 * Every provider adapter implements this. Adding a provider means adding one
 * new file that satisfies this interface — never a change to router.ts's
 * calling code, per SRS-019 §5 ("calling modules never choose a model
 * directly... provider swaps are a config-only change").
 */
export interface AIProviderAdapter {
  provider: AIProvider;
  call(args: { model: string; prompt: string }): Promise<{
    text: string;
    inputTokens: number;
    outputTokens: number;
  }>;
}
