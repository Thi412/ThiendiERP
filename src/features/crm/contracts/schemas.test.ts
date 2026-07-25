import { describe, expect, it } from "vitest";
import { SignContractSchema } from "./schemas";

const VALID_UUID = "11111111-1111-1111-1111-111111111111";

describe("SignContractSchema", () => {
  it("accepts a valid contract id and signed name", () => {
    const result = SignContractSchema.safeParse({
      contractId: VALID_UUID,
      signedByName: "Nguyen Van A",
    });
    expect(result.success).toBe(true);
  });

  it("rejects a signed name shorter than 2 characters", () => {
    const result = SignContractSchema.safeParse({ contractId: VALID_UUID, signedByName: "A" });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid contract id", () => {
    const result = SignContractSchema.safeParse({ contractId: "not-a-uuid", signedByName: "Nguyen Van A" });
    expect(result.success).toBe(false);
  });
});
