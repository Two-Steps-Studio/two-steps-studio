// URL-based locales (decision 2026-12-08): /pl/... and /en/..., Polish by
// default. Pure helpers so the proxy, links and tests share one rule set.

export const LOCALES = ["pl", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "pl";
export const LOCALE_COOKIE = "NEXT_LOCALE";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** The locale a path starts with, e.g. "/en/games" -> "en". */
export function localeFromPath(pathname: string): Locale | null {
  const first = pathname.split("/")[1];
  return isLocale(first) ? first : null;
}

/** "/en/games" -> "/games", "/en" -> "/". Paths without a locale stay as-is. */
export function stripLocale(pathname: string): string {
  const locale = localeFromPath(pathname);
  if (!locale) return pathname;
  return pathname.slice(locale.length + 1) || "/";
}

/**
 * Prefix an internal href with a locale. Leaves alone what isn't a page
 * path: external URLs, anchors, /api, files with an extension, and paths
 * that already carry a locale.
 */
export function withLocale(href: string, locale: Locale): string {
  if (!href.startsWith("/") || href.startsWith("//")) return href;
  const path = href.split(/[?#]/)[0];
  if (path.startsWith("/api/") || path.startsWith("/auth/") || path.startsWith("/ingest")) return href;
  if (/\.[a-z0-9]+$/i.test(path)) return href;
  if (localeFromPath(path)) return href;
  return href === "/" ? `/${locale}` : `/${locale}${href.startsWith("/?") || href.startsWith("/#") ? href.slice(1) : href}`;
}

/** Pick a locale for a visitor without one in the URL. A browser set to
 *  neither language gets English (kenic, 2026-12-28); one that names no
 *  language at all gets the default. */
export function preferredLocale(cookie: string | undefined, acceptLanguage: string | null): Locale {
  if (isLocale(cookie)) return cookie;
  let foreign = false;
  for (const part of (acceptLanguage ?? "").split(",")) {
    const lang = part.split(/[;-]/)[0].trim().toLowerCase();
    if (isLocale(lang)) return lang;
    if (/^[a-z]+$/.test(lang)) foreign = true;
  }
  return foreign ? "en" : DEFAULT_LOCALE;
}

/** Locale for Intl dates/numbers: British English on /en (day before month, as in the EU). */
export function intlLocale(lang: Locale): "pl-PL" | "en-GB" {
  return lang === "pl" ? "pl-PL" : "en-GB";
}
