import { describe, expect, it } from "vitest";
import { excerpt, isJournalKind, localizeEntry } from "./journal";

describe("journal helpers", () => {
  it("cuts excerpts on a word and flattens whitespace", () => {
    expect(excerpt("krótki\n\ntekst")).toBe("krótki tekst");
    const long = "słowo ".repeat(60);
    const out = excerpt(long, 50);
    expect(out.endsWith("…")).toBe(true);
    expect(out.length).toBeLessThanOrEqual(51);
    expect(out).not.toMatch(/ …$/);
    expect(excerpt(null)).toBe("");
  });

  it("falls back to Polish on /en", () => {
    const e = { title: "Tytuł", title_en: "Title", content: "Treść", content_en: null };
    expect(localizeEntry(e, "en")).toEqual({ title: "Title", content: "Treść", fallback: true });
    expect(localizeEntry(e, "pl")).toEqual({ title: "Tytuł", content: "Treść", fallback: false });
  });

  it("knows the kinds", () => {
    expect(isJournalKind("devlog")).toBe(true);
    expect(isJournalKind("blog")).toBe(false);
  });
});
