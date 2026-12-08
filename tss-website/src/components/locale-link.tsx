"use client";

import NextLink from "next/link";
import { useParams } from "next/navigation";
import type { ComponentProps } from "react";
import { DEFAULT_LOCALE, isLocale, withLocale } from "@/lib/i18n";

type Props = ComponentProps<typeof NextLink>;

/**
 * next/link that keeps the visitor in their language: internal hrefs like
 * "/games" become "/pl/games" or "/en/games". External URLs, /api and files
 * pass through untouched (see withLocale).
 */
export default function Link({ href, ...props }: Props) {
  const params = useParams<{ lang?: string }>();
  const locale = isLocale(params?.lang) ? params.lang : DEFAULT_LOCALE;
  const localized =
    typeof href === "string"
      ? withLocale(href, locale)
      : href && typeof href.pathname === "string"
        ? { ...href, pathname: withLocale(href.pathname, locale) }
        : href;
  return <NextLink href={localized} {...props} />;
}
