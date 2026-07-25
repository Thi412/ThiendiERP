import { describe, expect, it } from "vitest";
import { CreateTemplateSchema } from "./templates";

describe("CreateTemplateSchema", () => {
  it("accepts a minimal valid template", () => {
    const result = CreateTemplateSchema.safeParse({
      module: "immigration",
      name: "Test Template",
      criteria: {},
      items: [{ label: "Passport" }],
    });
    expect(result.success).toBe(true);
  });

  it("rejects a template with zero items", () => {
    const result = CreateTemplateSchema.safeParse({
      module: "immigration",
      name: "Test Template",
      criteria: {},
      items: [],
    });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid module", () => {
    const result = CreateTemplateSchema.safeParse({
      module: "marketing",
      name: "Test Template",
      criteria: {},
      items: [{ label: "X" }],
    });
    expect(result.success).toBe(false);
  });

  it("accepts a criteria object with string keys/values", () => {
    const result = CreateTemplateSchema.safeParse({
      module: "immigration",
      name: "Test Template",
      criteria: { country: "Canada", program_type: "study_permit" },
      items: [{ label: "Passport" }],
    });
    expect(result.success).toBe(true);
  });

  it("defaults isRequired to true when omitted", () => {
    const result = CreateTemplateSchema.safeParse({
      module: "immigration",
      name: "Test Template",
      criteria: {},
      items: [{ label: "Passport" }],
    });
    expect(result.success).toBe(true);
    if (result.success && result.data.items[0]) {
      expect(result.data.items[0].isRequired).toBe(true);
    }
  });
});
