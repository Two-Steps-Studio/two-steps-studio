"use client";

// Drop-in for next/navigation in client components: usePathname() returns
// the path without the /pl or /en prefix (so "/games" comparisons keep
// working), and useRouter() keeps the visitor in their language.
import { useMemo } from "react";
import {
  useParams,
  usePathname as useNextPathname,
  useRouter as useNextRouter,
} from "next/navigation";
import { DEFAULT_LOCALE, isLocale, stripLocale, withLocale, type Locale } from "@/lib/i18n";

export * from "next/navigation";

export function useLocale(): Locale {
  const params = useParams<{ lang?: string }>();
  return isLocale(params?.lang) ? params.lang : DEFAULT_LOCALE;
}

export function usePathname(): string {
  return stripLocale(useNextPathname() ?? "/");
}

export function useRouter(): ReturnType<typeof useNextRouter> {
  const router = useNextRouter();
  const locale = useLocale();
  return useMemo(
    () => ({
      ...router,
      push: (href, options) => router.push(withLocale(href, locale), options),
      replace: (href, options) => router.replace(withLocale(href, locale), options),
      prefetch: (href, options) => router.prefetch(withLocale(href, locale), options),
    }),
    [router, locale]
  );
}
