"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CredentialsSchema } from "./schemas";

/**
 * Authentication Server Actions — Phase 1 Workstream C.
 *
 * Email + password is the Phase 1 baseline (SECURITY_GUIDELINES.md §2).
 * Magic Link and OAuth remain "supported by Supabase Auth but not wired up
 * yet" per SYSTEM_ARCHITECTURE.md §7 — adding them later is a new form +
 * a new Server Action here, not a change to the session/RLS/permission
 * machinery these actions share with everything else.
 */

export interface AuthActionResult {
  success: boolean;
  error?: string;
  /** Set when Supabase requires email confirmation before a session exists. */
  requiresEmailConfirmation?: boolean;
}

export async function signInWithPassword(
  _prevState: AuthActionResult | null,
  formData: FormData,
): Promise<AuthActionResult> {
  const parsed = CredentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    // Per API_GUIDELINES.md — never expose internal error detail. Supabase's
    // own message here is already user-safe ("Invalid login credentials"),
    // so it's passed through rather than replaced with something vaguer.
    return { success: false, error: error.message };
  }

  redirect("/dashboard");
}

export async function signUpWithPassword(
  _prevState: AuthActionResult | null,
  formData: FormData,
): Promise<AuthActionResult> {
  const parsed = CredentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp(parsed.data);

  if (error) {
    return { success: false, error: error.message };
  }

  // core.handle_new_auth_user() (migration 002) has already created a
  // matching core.users row with status = 'inactive' and no role/branch —
  // an admin must assign both before this person can see anything beyond
  // their own profile (see (app)/layout.tsx's "pending assignment" state).
  if (!data.session) {
    // Project has email confirmation enabled (staging/prod default) — no
    // session yet until the user clicks the confirmation link.
    return { success: true, requiresEmailConfirmation: true };
  }

  redirect("/dashboard");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
