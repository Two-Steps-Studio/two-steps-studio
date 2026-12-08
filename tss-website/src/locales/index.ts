import en from "./en.json";
import pl from "./pl.json";
import type { Messages } from "./_types";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/lib/i18n";

export { DEFAULT_LOCALE, LOCALES, type Locale };
export type LocaleMessages = Messages;

// Both locales are bundled: the language comes from the URL and is known
// during server rendering, so the first HTML is already in the right
// language (no client-side swap after hydration).
export const messages: Record<Locale, LocaleMessages> = {
  pl: pl as unknown as LocaleMessages,
  en: en as unknown as LocaleMessages,
};

export async function loadMessages(locale: Locale): Promise<LocaleMessages> {
  return messages[locale];
}

export function preloadLocale(_locale: Locale): void {}
