import { describe, expect, it } from "vitest";
import { ilikeAny, searchTerm, SEARCH_MAX_LENGTH } from "./search";

describe("searchTerm", () => {
  it("trims and collapses spaces", () => {
    expect(searchTerm("  sky   isles ")).toBe("sky isles");
  });

  it("strips PostgREST syntax and wildcards so the term can't change the filter", () => {
    expect(searchTerm("a,b.eq.1)or(%_\\*")).toBe("a b.eq.1 or");
  });

  it("caps the length and rejects non-strings", () => {
    expect(searchTerm("x".repeat(80))).toHaveLength(SEARCH_MAX_LENGTH);
    expect(searchTerm(["sky"])).toBe("");
    expect(searchTerm(undefined)).toBe("");
  });

  it("keeps Polish letters", () => {
    expect(searchTerm("Zażółć")).toBe("Zażółć");
  });
});

describe("ilikeAny", () => {
  it("matches the term in every column", () => {
    expect(ilikeAny(["title", "title_en"], "sky")).toBe("title.ilike.%sky%,title_en.ilike.%sky%");
  });
});
