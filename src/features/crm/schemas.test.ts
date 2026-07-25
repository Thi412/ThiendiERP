import { describe, expect, it } from "vitest";
import { CreateLeadSchema, MarkOpportunityLostSchema } from "./schemas";

describe("CreateLeadSchema", () => {
  it("accepts a minimal valid Lead (name + source only)", () => {
    const result = CreateLeadSchema.safeParse({
      fullName: "Nguyen Van A",
      source: "facebook",
    });
    expect(result.success).toBe(true);
  });

  it("rejects a full name shorter than 2 characters", () => {
    const result = CreateLeadSchema.safeParse({ fullName: "A", source: "facebook" });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid source", () => {
    const result = CreateLeadSchema.safeParse({ fullName: "Nguyen Van A", source: "carrier_pigeon" });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid email when one is provided", () => {
    const result = CreateLeadSchema.safeParse({
      fullName: "Nguyen Van A",
      source: "google",
      email: "not-an-email",
    });
    expect(result.success).toBe(false);
  });

  it("allows an empty-string email/phone (optional fields left blank in a form)", () => {
    const result = CreateLeadSchema.safeParse({
      fullName: "Nguyen Van A",
      source: "referral",
      email: "",
      phone: "",
    });
    expect(result.success).toBe(true);
  });
});

describe("MarkOpportunityLostSchema", () => {
  const VALID_UUID = "11111111-1111-1111-1111-111111111111";

  it("requires a reason of at least 3 characters", () => {
    const result = MarkOpportunityLostSchema.safeParse({ opportunityId: VALID_UUID, reason: "no" });
    expect(result.success).toBe(false);
  });

  it("accepts a valid reason", () => {
    const result = MarkOpportunityLostSchema.safeParse({
      opportunityId: VALID_UUID,
      reason: "Went with a competitor.",
    });
    expect(result.success).toBe(true);
  });
});
