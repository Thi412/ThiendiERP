"use client";

import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { signUpWithPassword, type AuthActionResult } from "@/lib/auth/actions";

const initialState: AuthActionResult | null = null;

function SubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full rounded-md bg-primary px-4 py-2 text-small font-medium text-white transition-colors disabled:opacity-50"
    >
      {pending ? "Creating account..." : "Create account"}
    </button>
  );
}

export function SignupForm() {
  const [state, formAction] = useFormState(signUpWithPassword, initialState);

  if (state?.requiresEmailConfirmation) {
    return (
      <p className="text-body">
        Check your email to confirm your account before signing in.
      </p>
    );
  }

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
          autoComplete="new-password"
          minLength={8}
          className="rounded-md border border-border bg-background px-3 py-2 text-body outline-none focus:ring-2 focus:ring-primary"
        />
        <span className="text-caption text-neutral-500">At least 8 characters.</span>
      </div>

      {state?.error && (
        <p role="alert" className="text-small text-danger">
          {state.error}
        </p>
      )}

      <SubmitButton />

      <p className="text-center text-small text-neutral-500">
        New accounts start unassigned — an admin must set your role and
        branch before you can see anything beyond your own profile.
      </p>

      <p className="text-center text-small text-neutral-500">
        Already have an account?{" "}
        <Link href="/login" className="text-primary underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
