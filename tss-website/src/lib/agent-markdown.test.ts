import { describe, expect, it } from "vitest";
import { SITE_MARKDOWN, wantsMarkdown } from "./agent-markdown";

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36";

describe("wantsMarkdown", () => {
  it("serves markdown when asked for it", () => {
    expect(wantsMarkdown("text/markdown", "curl/8.0")).toBe(true);
    expect(wantsMarkdown("text/markdown, text/html;q=0.9", CHROME)).toBe(true);
  });

  it("keeps HTML for browsers", () => {
    expect(wantsMarkdown("text/html,application/xhtml+xml,*/*;q=0.8", CHROME)).toBe(false);
    expect(wantsMarkdown("*/*", CHROME)).toBe(false);
  });

  it("gives agents acting for a person markdown unless they ask for HTML", () => {
    expect(wantsMarkdown("*/*", "Claude-User/1.0")).toBe(true);
    expect(wantsMarkdown("", "Mozilla/5.0 (compatible; ChatGPT-User/1.0)")).toBe(true);
    expect(wantsMarkdown("text/html", "Claude-User/1.0")).toBe(false);
  });
});

it("starts with a top-level heading", () => {
  expect(SITE_MARKDOWN.startsWith("# Two Steps Studio\n")).toBe(true);
});
