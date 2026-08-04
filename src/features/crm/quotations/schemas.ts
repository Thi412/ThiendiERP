import { z } from "zod";

/**
 * Validation for creating a Quotation (SRS-014, amended, §11). The line
 * items array mirrors exactly what crm.create_quotation_draft() (migration
 * 018) expects as its p_items jsonb argument — this schema is what
 * guarantees the client can never send it something malformed.
 */
export const QuotationItemSchema = z.object({
  productName: z.string().min(1, "Enter a product/service name."),
  description: z.string().optional(),
  quantity: z.coerce.number().positive("Quantity must be greater than 0."),
  unitPrice: z.coerce.number().nonnegative("Unit price cannot be negative."),
  productType: z.enum(["education", "immigration", "other"]),
  courseCategory: z.enum(["study_abroad", "language_center"]).optional(),
  country: z.string().optional(),
});

export const CreateQuotationSchema = z.object({
  opportunityId: z.string().uuid(),
  validUntil: z.string().optional().or(z.literal("")),
  discountPercent: z.coerce.number().min(0).max(100).default(0),
  items: z.array(QuotationItemSchema).min(1, "Add at least one line item."),
});

export type CreateQuotationInput = z.infer<typeof CreateQuotationSchema>;

export const RejectQuotationSchema = z.object({
  quotationId: z.string().uuid(),
  reason: z.string().min(3, "Enter a reason for rejecting this Quotation."),
});
