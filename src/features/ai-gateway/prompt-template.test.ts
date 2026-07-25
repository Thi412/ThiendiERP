import { describe, expect, it } from "vitest";
import { renderPrompt } from "./prompt-template";

describe("renderPrompt", () => {
  it("substitutes a single token", () => {
    const result = renderPrompt("Echo: {{input}}", { input: "hello world" });
    expect(result).toBe("Echo: hello world");
  });

  it("substitutes multiple distinct tokens", () => {
    const result = renderPrompt("{{greeting}}, {{name}}!", {
      greeting: "Hello",
      name: "Thiên Di",
    });
    expect(result).toBe("Hello, Thiên Di!");
  });

  it("replaces a missing token with an empty string rather than leaving the placeholder", () => {
    const result = renderPrompt("Value: {{missing}}", {});
    expect(result).toBe("Value: ");
  });

  it("tolerates extra whitespace inside the token braces", () => {
    const result = renderPrompt("{{  input  }}", { input: "trimmed" });
    expect(result).toBe("trimmed");
  });

  it("coerces non-string input values to strings", () => {
    const result = renderPrompt("Count: {{count}}", { count: 42 });
    expect(result).toBe("Count: 42");
  });

  it("leaves the template untouched when it has no tokens", () => {
    const result = renderPrompt("No tokens here.", { input: "ignored" });
    expect(result).toBe("No tokens here.");
  });
});
