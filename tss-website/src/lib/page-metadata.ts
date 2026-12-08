import type { Metadata } from "next";
import { DEFAULT_LOCALE, isLocale, withLocale, type Locale } from "@/lib/i18n";
import { messages } from "@/locales";

/** canonical + hreflang for a page that exists under /pl and /en. */
export function localeAlternates(path: string, lang: Locale): Metadata["alternates"] {
  return {
    canonical: withLocale(path, lang),
    languages: { pl: withLocale(path, "pl"), en: withLocale(path, "en"), "x-default": withLocale(path, DEFAULT_LOCALE) },
  };
}

/** Link preview for pages without their own picture (PNG: social sites
 *  don't render SVG). A child's openGraph replaces the parent's whole, so
 *  each page that sets openGraph has to name an image again. */
export const SITE_OG_IMAGE = { url: "/og/island-studio.png", width: 1200, height: 630 };

type PageKey = keyof (typeof messages)["pl"]["meta"];

/**
 * generateMetadata for a page whose title and description are fixed texts:
 * both come from `meta.<key>` in the locale, so /pl gets Polish ones.
 *   export const generateMetadata = pageMetadata("contact", "/contact");
 */
export function pageMetadata(key: PageKey, path: string, extra: Metadata = {}) {
  return async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
    const raw = (await params).lang;
    const lang = isLocale(raw) ? raw : DEFAULT_LOCALE;
    const { title: name, description } = messages[lang].meta[key];
    const title = `${name} - Two Steps Studio`;
    return {
      title,
      description,
      alternates: localeAlternates(path, lang),
      openGraph: { title, description, url: withLocale(path, lang), images: [SITE_OG_IMAGE] },
      ...extra,
    };
  };
}
