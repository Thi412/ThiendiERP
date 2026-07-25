"use client";

import { useFormState, useFormStatus } from "react-dom";
import { createLead, type CrmActionResult } from "@/features/crm/actions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const initialState: CrmActionResult | null = null;

const SOURCE_OPTIONS = [
  { value: "facebook", label: "Facebook" },
  { value: "tiktok", label: "TikTok" },
  { value: "google", label: "Google" },
  { value: "referral", label: "Referral" },
  { value: "walk_in", label: "Walk-in" },
  { value: "event", label: "Event" },
  { value: "partner", label: "Partner" },
  { value: "other", label: "Other" },
] as const;

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Creating..." : "Create Lead"}
    </Button>
  );
}

export function CreateLeadForm() {
  const [state, formAction] = useFormState(createLead, initialState);

  return (
    <form action={formAction} className="flex max-w-lg flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label htmlFor="fullName" className="text-small font-medium">
          Full name
        </label>
        <Input id="fullName" name="fullName" required />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="phone" className="text-small font-medium">
          Phone
        </label>
        <Input id="phone" name="phone" type="tel" />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="email" className="text-small font-medium">
          Email
        </label>
        <Input id="email" name="email" type="email" />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="source" className="text-small font-medium">
          Source
        </label>
        <select
          id="source"
          name="source"
          required
          defaultValue=""
          className="h-9 rounded-md border border-border bg-background px-3 text-body outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="" disabled>
            Select a source...
          </option>
          {SOURCE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="notes" className="text-small font-medium">
          Notes
        </label>
        <textarea
          id="notes"
          name="notes"
          rows={3}
          className="rounded-md border border-border bg-background px-3 py-2 text-body outline-none focus:ring-2 focus:ring-primary"
        />
      </div>

      {state?.error && (
        <p role="alert" className="text-small text-danger">
          {state.error}
        </p>
      )}

      <SubmitButton />
    </form>
  );
}
