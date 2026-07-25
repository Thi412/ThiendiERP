import type { AIProviderAdapter } from "../types";

/**
 * Real Anthropic Messages API integration — Phase 1's "one real provider
 * integration wired end-to-end" (Phase 1 Implementation Plan, Workstream G).
 * This is the only file in the codebase that talks to Anthropic directly;
 * no other module may import this — they all go through
 * features/ai-gateway/service.ts's public API instead (SRS-019 §5).
 */
export const anthropicAdapter: AIProviderAdapter = {
  provider: "anthropic",

  async call({ model, prompt }) {
    const apiKey = process.env.ANTHROPIC_API_KEY;

    if (!apiKey) {
      throw new Error(
        "ANTHROPIC_API_KEY is not configured. Set it in your environment " +
          "(.env.local for local dev, or the hosting platform's secret store " +
          "for staging/prod) before the AI Gateway can route to Anthropic.",
      );
    }

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 512,
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`Anthropic API error (${response.status}): ${errorBody}`);
    }

    const data = (await response.json()) as {
      content: { type: string; text?: string }[];
      usage: { input_tokens: number; output_tokens: number };
    };

    const text = data.content.find((block) => block.type === "text")?.text ?? "";

    return {
      text,
      inputTokens: data.usage.input_tokens,
      outputTokens: data.usage.output_tokens,
    };
  },
};
