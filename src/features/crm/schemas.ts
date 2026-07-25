import { z } from "zod";

/**
 * Validation for Lead creation (SRS-010, amended — Create/Edit Lead
 * screen). Split into its own module so it's unit-testable without a
 * Supabase client, per the pattern established for auth (lib/auth/schemas.ts).
 */
export const CreateLeadSchema = z.object({
  fullName: z.string().min(2, "Enter the lead's full name."),
  phone: z.string().min(6, "Enter a valid phone number.").optional().or(z.literal("")),
  email: z.string().email("Enter a valid email address.").optional().or(z.literal("")),
  source: z.enum(["facebook", "tiktok", "google", "referral", "walk_in", "event", "partner", "other"], {
    errorMap: () => ({ message: "Select where this Lead came from." }),
  }),
  notes: z.string().optional(),
});

export type CreateLeadInput = z.infer<typeof CreateLeadSchema>;

/** Validation for marking an Opportunity Lost (SRS-011/SRS-013, amended). */
export const MarkOpportunityLostSchema = z.object({
  opportunityId: z.string().uuid(),
  reason: z.string().min(3, "Enter a reason this Opportunity was lost."),
});
