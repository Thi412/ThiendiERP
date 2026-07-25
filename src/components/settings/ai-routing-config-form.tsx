"use client";

import { useFormState, useFormStatus } from "react-dom";
import { updateAIRoutingConfig } from "@/features/settings/ai-routing";
import type { SettingsActionResult } from "@/features/settings/actions";
import { Button } from "@/components/ui/button";

const initialState: SettingsActionResult | null = null;

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Saving..." : "Save"}
    </Button>
  );
}

/**
 * Deliberately a raw JSON editor, not a per-feature form — SRS-019 §5's
 * routing table shape (feature name -> {provider, model}) is exactly what
 * the AI Gateway's router.ts reads at request time, so this textarea is
 * editing the real config, not a mock of it. A friendlier per-row UI is
 * future work once more than one feature actually needs routing
 * configured (Phase 1 seeds only `core.test_echo`).
 */
export function AIRoutingConfigForm({ initialValue }: { initialValue: string }) {
  const [state, formAction] = useFormState(updateAIRoutingConfig, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <label htmlFor="configJson" className="text-small font-medium">
        Routing config (JSON: feature name → provider/model)
      </label>
      <textarea
        id="configJson"
        name="configJson"
        defaultValue={initialValue}
        rows={10}
        spellCheck={false}
        className="rounded-md border border-border bg-background p-3 font-mono text-small outline-none focus:ring-2 focus:ring-primary"
      />
      {state?.error && (
        <p role="alert" className="text-small text-danger">
          {state.error}
        </p>
      )}
      <SubmitButton />
    </form>
  );
}
