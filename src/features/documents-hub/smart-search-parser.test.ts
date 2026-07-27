import { describe, it, expect } from "vitest";
import { parseSmartSearch } from "./smart-search-parser";

describe("parseSmartSearch", () => {
  it("parses document type + country + expired keyword", () => {
    const result = parseSmartSearch("passport canada expired");
    expect(result.documentType).toBe("Passport");
    expect(result.country).toBe("Canada");
    expect(result.isExpiredKeyword).toBe(true);
    expect(result.search).toBeUndefined();
  });

  it("parses a status keyword", () => {
    const result = parseSmartSearch("missing documents");
    expect(result.status).toBe("pending");
  });

  it("falls back to plain text search when nothing matches a known vocabulary", () => {
    const result = parseSmartSearch("Nguyen Van A");
    expect(result.documentType).toBeUndefined();
    expect(result.country).toBeUndefined();
    expect(result.search).toBe("nguyen van a");
  });

  it("combines a recognized type with leftover free text", () => {
    const result = parseSmartSearch("transcript hoai thi");
    expect(result.documentType).toBe("Transcript");
    expect(result.search).toBe("hoai thi");
  });

  it("returns an empty object for an empty query", () => {
    expect(parseSmartSearch("   ")).toEqual({});
  });
});
