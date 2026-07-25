import { describe, expect, it } from "vitest";
import { CreateBranchSchema } from "./branches";

describe("CreateBranchSchema", () => {
  it("accepts a minimal valid branch (name only)", () => {
    const result = CreateBranchSchema.safeParse({ name: "Da Nang Branch" });
    expect(result.success).toBe(true);
  });

  it("rejects a name shorter than 2 characters", () => {
    const result = CreateBranchSchema.safeParse({ name: "D" });
    expect(result.success).toBe(false);
  });

  it("accepts optional code and country", () => {
    const result = CreateBranchSchema.safeParse({ name: "Da Nang Branch", code: "DN-01", country: "Vietnam" });
    expect(result.success).toBe(true);
  });
});
