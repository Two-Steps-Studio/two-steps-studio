import { describe, expect, it } from "vitest";
import { journalFeedXml } from "./journal-feed";

const entry = {
  slug: "devlog-1",
  title: "Mosty & liny <1>",
  title_en: "Bridges",
  content: "Treść wpisu",
  content_en: null,
  published_at: "2026-12-06T10:00:00Z",
};

describe("journalFeedXml", () => {
  it("escapes text and links each entry in its language", () => {
    const xml = journalFeedXml([entry], "pl", { title: "Journal", description: "Co słychać" });
    expect(xml).toContain("<title>Mosty &amp; liny &lt;1&gt;</title>");
    expect(xml).toContain("<link>https://twostepsstudio.gg/pl/journal/devlog-1</link>");
    expect(xml).toContain("<pubDate>Sun, 06 Dec 2026 10:00:00 GMT</pubDate>");
    expect(xml).toContain('href="https://twostepsstudio.gg/pl/journal/feed.xml"');
  });

  it("uses the English title on /en and skips unpublished entries", () => {
    const xml = journalFeedXml([entry, { ...entry, slug: "draft", published_at: null }], "en", { title: "J", description: "D" });
    expect(xml).toContain("<title>Bridges</title>");
    expect(xml).toContain("/en/journal/devlog-1");
    expect(xml).not.toContain("draft");
  });
});
