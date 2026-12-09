import { withLocale, type Locale } from "./i18n";
import { excerpt, localizeEntry, type JournalEntry } from "./journal";

export const SITE_ORIGIN = "https://twostepsstudio.gg";

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** RSS 2.0 for the Journal in one language: title, link and a short excerpt per entry. */
export function journalFeedXml(
  entries: (Pick<JournalEntry, "slug" | "title" | "title_en" | "content" | "content_en"> & { published_at: string | null })[],
  lang: Locale,
  channel: { title: string; description: string },
): string {
  const home = `${SITE_ORIGIN}${withLocale("/journal", lang)}`;
  const items = entries
    .filter((e) => e.published_at)
    .map((e) => {
      const { title, content } = localizeEntry(e, lang);
      const url = `${SITE_ORIGIN}${withLocale(`/journal/${e.slug}`, lang)}`;
      return [
        "<item>",
        `<title>${escapeXml(title)}</title>`,
        `<link>${url}</link>`,
        `<guid isPermaLink="true">${url}</guid>`,
        `<pubDate>${new Date(e.published_at as string).toUTCString()}</pubDate>`,
        `<description>${escapeXml(excerpt(content, 300))}</description>`,
        "</item>",
      ].join("");
    });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>',
    `<title>${escapeXml(channel.title)}</title>`,
    `<link>${home}</link>`,
    `<description>${escapeXml(channel.description)}</description>`,
    `<language>${lang}</language>`,
    `<atom:link href="${home}/feed.xml" rel="self" type="application/rss+xml"/>`,
    ...items,
    "</channel></rss>",
  ].join("\n");
}
