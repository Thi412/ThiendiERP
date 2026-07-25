import { describe, expect, it } from "vitest";
import { AssignUserRoleSchema } from "./schemas";

const VALID_UUID = "11111111-1111-1111-1111-111111111111";

describe("AssignUserRoleSchema", () => {
  it("accepts three valid UUIDs", () => {
    const result = AssignUserRoleSchema.safeParse({
      userId: VALID_UUID,
      roleId: VALID_UUID,
      branchId: VALID_UUID,
    });
    expect(result.success).toBe(true);
  });

  it("rejects a non-UUID roleId (e.g. an empty <select> default)", () => {
    const result = AssignUserRoleSchema.safeParse({
      userId: VALID_UUID,
      roleId: "",
      branchId: VALID_UUID,
    });
    expect(result.success).toBe(false);
  });

  it("rejects a missing branchId", () => {
    const result = AssignUserRoleSchema.safeParse({ userId: VALID_UUID, roleId: VALID_UUID });
    expect(result.success).toBe(false);
  });
});
