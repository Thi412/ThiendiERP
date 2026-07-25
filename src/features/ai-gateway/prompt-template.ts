/**
 * Minimal `{{token}}` template substitution used by the AI Gateway
 * (features/ai-gateway/service.ts) to render a stored Prompt Library entry
 * (SRS-019 §9) against a Job's input payload. Pulled into its own pure
 * module so it's unit-testable without needing a Supabase client or a real
 * provider call — see prompt-template.test.ts.
 *
 * A more capable templating approach can replace this later without
 * touching any calling module, since service.ts only depends on this
 * function's signature, not its internals.
 */
export function renderPrompt(template: string, input: Record<string, unknown>): string {
  return template.replace(/{{\s*(\w+)\s*}}/g, (_match, key: string) => {
    const value = input[key];
    return value !== undefined ? String(value) : "";
  });
}
