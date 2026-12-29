import en from "./en.json";
import pl from "./pl.json";
import type { Messages } from "./_types";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/lib/i18n";

export { DEFAULT_LOCALE, LOCALES, type Locale };
export type LocaleMessages = Messages;

// Server code only. In a client component take the texts from useLanguage():
// importing this there sends both languages (60 KB) to every visitor.
export const messages: Record<Locale, LocaleMessages> = {
  pl: pl as unknown as LocaleMessages,
  en: en as unknown as LocaleMessages,
};
