import { z } from "zod";

/** Validation for marking a Contract as Signed (SRS-015, amended). */
export const SignContractSchema = z.object({
  contractId: z.string().uuid(),
  signedByName: z.string().min(2, "Enter the customer's full name as signed."),
});

export type SignContractInput = z.infer<typeof SignContractSchema>;
