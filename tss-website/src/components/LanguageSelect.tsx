"use client";

import { useLanguage } from "@/hooks/use-translation";
import { cn } from "@/lib/utils";

/** PL / EN side by side: with two languages a menu only hides the other one. */
export function LanguageSelect() {
  const { t, availableLanguages, language, setLanguage } = useLanguage();
  return (
    <div role="group" aria-label={t.settings.language} className="flex items-center">
      {availableLanguages.map((locale) => (
        <button
          key={locale}
          type="button"
          lang={locale}
          aria-pressed={language === locale}
          onClick={() => setLanguage(locale)}
          className={cn(
            "h-10 cursor-pointer rounded-xl px-2.5 text-sm font-semibold underline-offset-[6px] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--color-ring)]",
            language === locale ? "text-[var(--text)] underline decoration-2" : "text-muted-foreground hover:text-[var(--text)]"
          )}
        >
          {locale.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
