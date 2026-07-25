import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("cn", () => {
  it("joins multiple class strings", () => {
    expect(cn("flex", "items-center")).toBe("flex items-center");
  });

  it("resolves conflicting Tailwind classes in favor of the later one", () => {
    // This is the entire reason components/ui/* use cn() instead of plain
    // string concatenation — a consumer passing className="p-2" to override
    // a component's default "p-4" must actually win.
    expect(cn("p-4", "p-2")).toBe("p-2");
  });

  it("drops falsy values", () => {
    expect(cn("flex", false && "hidden", null, undefined, "gap-2")).toBe("flex gap-2");
  });

  it("supports conditional object syntax", () => {
    expect(cn("btn", { "btn-active": true, "btn-disabled": false })).toBe("btn btn-active");
  });
});
