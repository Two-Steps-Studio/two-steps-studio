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
// Types only: importing `messages` here would send both languages to every
// visitor. The texts come from the provider (components/i18n/).
import type { LocaleMessages } from "@/locales";
import { LOCALES, LOCALE_COOKIE, stripLocale, withLocale, type Locale } from "@/lib/i18n";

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
  /** The plain texts behind `t`: the same object on every render, safe in effects. */
  messages: LocaleMessages;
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

export function TranslationProvider({ locale, messages, children }: { locale: Locale; messages: LocaleMessages; children: ReactNode }) {
  // The URL (/pl/..., /en/...) is the source of truth: the server layout
  // passes the locale in, so SSR and hydration render the same language.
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
      messages,
    }),
    [locale, setLocale, messages]
  );

  return (
    <TranslationContext.Provider value={value}>{children}</TranslationContext.Provider>
  );
}

export function useTranslation() {
  const ctx = useContext(TranslationContext);
  if (!ctx) throw new Error("useTranslation needs TranslationProvider (components/Providers.tsx)");
  return ctx;
}

/** Back-compat alias. Existing code can keep importing `useLanguage`. */
export const useLanguage = useTranslation;