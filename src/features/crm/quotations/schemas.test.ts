import { describe, expect, it } from "vitest";
import { CreateQuotationSchema, RejectQuotationSchema } from "./schemas";

const VALID_UUID = "11111111-1111-1111-1111-111111111111";

describe("CreateQuotationSchema", () => {
  it("accepts a valid Quotation with one line item", () => {
    const result = CreateQuotationSchema.safeParse({
      opportunityId: VALID_UUID,
      discountPercent: 10,
      items: [
        { productName: "IELTS Prep", quantity: 1, unitPrice: 15000000, productType: "education" },
      ],
    });
    expect(result.success).toBe(true);
  });

  it("rejects a Quotation with zero line items", () => {
    const result = CreateQuotationSchema.safeParse({
      opportunityId: VALID_UUID,
      items: [],
    });
    expect(result.success).toBe(false);
  });

  it("rejects a negative unit price", () => {
    const result = CreateQuotationSchema.safeParse({
      opportunityId: VALID_UUID,
      items: [{ productName: "X", quantity: 1, unitPrice: -100, productType: "other" }],
    });
    expect(result.success).toBe(false);
  });

  it("rejects a zero or negative quantity", () => {
    const result = CreateQuotationSchema.safeParse({
      opportunityId: VALID_UUID,
      items: [{ productName: "X", quantity: 0, unitPrice: 100, productType: "other" }],
    });
    expect(result.success).toBe(false);
  });

  it("rejects a discount percent above 100", () => {
    const result = CreateQuotationSchema.safeParse({
      opportunityId: VALID_UUID,
      discountPercent: 150,
      items: [{ productName: "X", quantity: 1, unitPrice: 100, productType: "other" }],
    });
    expect(result.success).toBe(false);
  });

  it("defaults discountPercent to 0 when omitted", () => {
    const result = CreateQuotationSchema.safeParse({
      opportunityId: VALID_UUID,
      items: [{ productName: "X", quantity: 1, unitPrice: 100, productType: "other" }],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.discountPercent).toBe(0);
    }
  });
});

describe("RejectQuotationSchema", () => {
  it("requires a reason of at least 3 characters", () => {
    const result = RejectQuotationSchema.safeParse({ quotationId: VALID_UUID, reason: "no" });
    expect(result.success).toBe(false);
  });

  it("accepts a valid reason", () => {
    const result = RejectQuotationSchema.safeParse({
      quotationId: VALID_UUID,
      reason: "Customer chose a competitor.",
    });
    expect(result.success).toBe(true);
  });
});
