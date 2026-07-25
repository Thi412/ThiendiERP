"use client";

import { useFormState, useFormStatus } from "react-dom";
import { createBranch } from "@/features/settings/branch-actions";
import type { SettingsActionResult } from "@/features/settings/actions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const initialState: SettingsActionResult | null = null;

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="sm" disabled={pending}>
      {pending ? "Creating..." : "Add Branch"}
    </Button>
  );
}

export function CreateBranchForm() {
  const [state, formAction] = useFormState(createBranch, initialState);

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2">
      <div className="flex flex-col gap-1">
        <label htmlFor="name" className="text-caption font-medium">
          Name
        </label>
        <Input id="name" name="name" required className="w-48" />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="code" className="text-caption font-medium">
          Code
        </label>
        <Input id="code" name="code" className="w-24" />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="country" className="text-caption font-medium">
          Country
        </label>
        <Input id="country" name="country" className="w-32" />
      </div>
      <SubmitButton />
      {state?.error && <p className="text-small text-danger">{state.error}</p>}
    </form>
  );
}
