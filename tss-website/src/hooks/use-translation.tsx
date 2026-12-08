"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "@/lib/locale-navigation";
import {
  DEFAULT_LOCALE,
  LOCALES,
  messages as bundledMessages,
  type Locale,
  type LocaleMessages,
} from "@/locales";
import { LOCALE_COOKIE, stripLocale, withLocale } from "@/lib/i18n";

// EN is bundled eagerly, so real strings are available synchronously on the
// very first render — server and client alike.
const DEFAULT_MESSAGES = bundledMessages[DEFAULT_LOCALE];


/**
 * Hybrid `t` — Proxy-backed object that also works as a dot-path function.
 *  - `t.settings.title`            // object access (legacy, keeps working)
 *  - `t("settings.theme.dark")`    // dot-path function (preferred for new code)
 */
export type TranslationT = LocaleMessages & ((path: string) => string);

interface TranslationContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  availableLocales: readonly Locale[];

  // Back-compat aliases for the previous `useLanguage` API. Existing consumers
  // destructure `language`, `setLanguage`, `availableLanguages`. These keep
  // working unchanged so the rename is purely additive.
  language: Locale;
  setLanguage: (locale: Locale) => void;
  availableLanguages: readonly Locale[];

  t: TranslationT;
}

const TranslationContext = createContext<TranslationContextValue | null>(null);

/**
 * Resolve a dot-path against a nested object. Returns undefined if any segment is missing.
 */
function lookupPath(obj: unknown, path: string): string | undefined {
  const segments = path.split(".");
  let current: unknown = obj;
  for (const seg of segments) {
    if (current == null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[seg];
  }
  return typeof current === "string" ? current : undefined;
}

/**
 * Build the hybrid `t`. The proxy delegates property access to the messages
 * object (recursively wrapping nested objects) and is also callable as a
 * dot-path function.
 */
function buildHybridT(messages: LocaleMessages): TranslationT {
  const callable = ((path: string) => {
    const value = lookupPath(messages, path);
    if (value === undefined) {
      if (process.env.NODE_ENV !== "production") {
        console.warn(`[i18n] Missing key: ${path}`);
      }
      return path;
    }
    return value;
  }) as TranslationT;

  const proxy = new Proxy(messages, {
    get(target, prop, receiver) {
      // Skip symbols (React DevTools, JSON.stringify checks, etc.).
      if (typeof prop === "symbol") return Reflect.get(target, prop, receiver);
      const value = Reflect.get(target, prop, receiver);
      if (value && typeof value === "object" && !Array.isArray(value)) {
        return buildHybridT(value as LocaleMessages);
      }
      return value;
    },
  });

  return new Proxy(callable, {
    get(_target, prop) {
      if (typeof prop === "symbol") return undefined;
      return (proxy as unknown as Record<PropertyKey, unknown>)[prop];
    },
  }) as TranslationT;
}

// Used when the provider is missing. It must be a real message tree: a proxy
// that returned itself for every property made `t.nav.login` a *function*,
// which React refuses to render and the DOM refuses as an attribute value.
// Only the callable form `t("nav.login")` ever worked with that fallback,
// while every existing consumer uses the object form.
const fallbackValue: TranslationContextValue = {
  locale: DEFAULT_LOCALE,
  setLocale: () => {},
  availableLocales: LOCALES,
  language: DEFAULT_LOCALE,
  setLanguage: () => {},
  availableLanguages: LOCALES,
  t: buildHybridT(DEFAULT_MESSAGES),
};

export function TranslationProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  // The URL (/pl/..., /en/...) is the source of truth: the server layout
  // passes the locale in, so SSR and hydration render the same language.
  const messages = bundledMessages[locale];
  const router = useRouter();
  const pathname = usePathname();

  // Switching language = going to the same page under the other prefix.
  // The cookie makes unprefixed links (and the next visit) keep the choice.
  const setLocale = useCallback(
    (next: Locale) => {
      if (next === locale) return;
      document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
      const search = typeof window !== "undefined" ? window.location.search : "";
      router.push(withLocale(stripLocale(pathname), next) + search);
    },
    [locale, pathname, router]
  );

  const value = useMemo<TranslationContextValue>(
    () => ({
      locale,
      setLocale,
      availableLocales: LOCALES,
      // Back-compat aliases
      language: locale,
      setLanguage: setLocale,
      availableLanguages: LOCALES,
      t: buildHybridT(messages),
    }),
    [locale, setLocale, messages]
  );

  return (
    <TranslationContext.Provider value={value}>{children}</TranslationContext.Provider>
  );
}

export function useTranslation() {
  const ctx = useContext(TranslationContext);
  if (!ctx) {
    // TranslationProvider not mounted — return no-op fallback so SSR doesn't throw.
    return fallbackValue;
  }
  return ctx;
}

/** Back-compat alias. Existing code can keep importing `useLanguage`. */
export const useLanguage = useTranslation;