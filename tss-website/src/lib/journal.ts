// Journal entries: rows of `news` (migration add-journal.sql). Pure, so
// tests and components can import it.
import type { Locale } from "@/lib/i18n";
import { pickText } from "./localized-text";

export const JOURNAL_KINDS = ["news", "devlog", "announcement"] as const;
export type JournalKind = (typeof JOURNAL_KINDS)[number];

export interface JournalEntry {
  id: number;
  slug: string;
  kind: JournalKind;
  title: string;
  title_en: string | null;
  content: string | null;
  content_en: string | null;
  image_url: string | null;
  author: string | null;
  published_at: string;
  project_id: string | null;
}

export const JOURNAL_COLUMNS =
  "id, slug, kind, title, title_en, content, content_en, image_url, author, published_at, project_id";

export function isJournalKind(value: unknown): value is JournalKind {
  return typeof value === "string" && (JOURNAL_KINDS as readonly string[]).includes(value);
}

export function localizeEntry(e: Pick<JournalEntry, "title" | "title_en" | "content" | "content_en">, lang: Locale) {
  const title = pickText(e.title, e.title_en, lang);
  const content = pickText(e.content, e.content_en, lang);
  return {
    title: title.value ?? e.title,
    content: content.value,
    fallback: title.fallback || content.fallback,
  };
}

/** First ~160 characters of the text, cut on a word, for cards and meta. */
export function excerpt(text: string | null, max = 160): string {
  const flat = (text ?? "").replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(" ") > max * 0.6 ? cut.lastIndexOf(" ") : max).trimEnd()}…`;
}

export function formatDate(iso: string, lang: Locale): string {
  return new Date(iso).toLocaleDateString(lang === "pl" ? "pl-PL" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
