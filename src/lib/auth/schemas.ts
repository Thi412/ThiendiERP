import { z } from "zod";

/**
 * Shared validation schemas for authentication Server Actions
 * (lib/auth/actions.ts). Pulled into their own module so they're testable
 * in isolation (see schemas.test.ts) without needing to exercise a real
 * Supabase Auth call — CODING_STANDARDS.md's "validate all input, never
 * trust client data" rule is only worth something if the validation logic
 * itself is verified correct.
 */
export const CredentialsSchema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

export type Credentials = z.infer<typeof CredentialsSchema>;
