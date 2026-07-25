import { describe, expect, it } from "vitest";
import { CredentialsSchema } from "./schemas";

describe("CredentialsSchema", () => {
  it("accepts a valid email and an 8+ character password", () => {
    const result = CredentialsSchema.safeParse({
      email: "sales@thiendi.dev",
      password: "correct-horse-battery",
    });

    expect(result.success).toBe(true);
  });

  it("rejects an invalid email", () => {
    const result = CredentialsSchema.safeParse({
      email: "not-an-email",
      password: "correct-horse-battery",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe("Enter a valid email address.");
    }
  });

  it("rejects a password shorter than 8 characters", () => {
    const result = CredentialsSchema.safeParse({
      email: "sales@thiendi.dev",
      password: "short1",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe("Password must be at least 8 characters.");
    }
  });

  it("rejects missing fields entirely rather than silently coercing them", () => {
    const result = CredentialsSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});
