"use client";

import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { signInWithPassword, type AuthActionResult } from "@/lib/auth/actions";

const initialState: AuthActionResult | null = null;

function SubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full rounded-md bg-primary px-4 py-2 text-small font-medium text-white transition-colors disabled:opacity-50"
    >
      {pending ? "Signing in..." : "Sign in"}
    </button>
  );
}

export function LoginForm() {
  const [state, formAction] = useFormState(signInWithPassword, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label htmlFor="email" className="text-small font-medium">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          className="rounded-md border border-border bg-background px-3 py-2 text-body outline-none focus:ring-2 focus:ring-primary"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="password" className="text-small font-medium">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className="rounded-md border border-border bg-background px-3 py-2 text-body outline-none focus:ring-2 focus:ring-primary"
        />
      </div>

      {state?.error && (
        // Errors describe what happened and never apologize — UI_UX_GUIDELINES.md's
        // interface-voice principle, carried over from frontend-design guidance.
        <p role="alert" className="text-small text-danger">
          {state.error}
        </p>
      )}

      <SubmitButton />

      <p className="text-center text-small text-neutral-500">
        No account yet?{" "}
        <Link href="/signup" className="text-primary underline">
          Create one
        </Link>
      </p>
    </form>
  );
}
