import type { Locale } from "@/lib/i18n";

/**
 * One field of TSS content in the visitor's language (decision 15): Polish
 * is always there, English is optional. On /en a missing English value
 * falls back to Polish, and `fallback` says so the page can mark it.
 */
export function pickText(
  pl: string | null | undefined,
  en: string | null | undefined,
  lang: Locale
): { value: string | null; fallback: boolean } {
  if (lang === "pl") return { value: pl ?? null, fallback: false };
  if (en?.trim()) return { value: en, fallback: false };
  return { value: pl ?? null, fallback: !!pl?.trim() };
}
