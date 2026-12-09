"use client";

import { useState } from "react";
import { m, AnimatePresence } from "framer-motion";
import { Languages } from "lucide-react";
import { Button } from "./ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "./ui/popover";
import { useLanguage } from "@/hooks/use-translation";
import type { Locale } from "@/locales";
import { cn } from "@/lib/utils";

export function LanguageSelect() {
  const { t, availableLanguages, language, setLanguage } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);

  const handleLanguageSelect = (lang: string) => {
    setLanguage(lang as Locale);
    setIsOpen(false);
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen} >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t.settings.language}
          className={cn(
            "relative rounded-2xl w-11 h-11 bg-[var(--bg)] border border-[var(--border-color)] transition-all cursor-pointer",
          )}
        >
          <Languages size={20} />
          <span className="absolute -top-1 -right-1 bg-[var(--color-general)] text-on-accent text-[0.625rem] px-1.5 rounded-full font-black">
            {language.toUpperCase()}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className={cn(
          "w-80 p-0 overflow-hidden bg-[var(--bg)] border border-[var(--border-color)] shadow-2xl rounded-2xl max-w-[calc(100vw-2rem)]",
        )}
        align="end"
      >
        {/* Lista języków */}
        <div className="max-h-[300px] overflow-y-auto p-2 space-y-1">
          <div className="px-3 py-2 text-sm font-bold text-[var(--text)] border-[var(--border-color)]">
            {t.settings.language}
          </div>
          {availableLanguages.map((locale) => (
            <m.button
              key={locale}
              onClick={() => handleLanguageSelect(locale)}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className={cn(
                "w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium transition-all",
                language === locale
                  ? "bg-[var(--color-general)]/20 text-ocean-ink"
                  : "hover:bg-white/5 hover:text-white dark:hover:text-black",
              )}
            >
              {locale.toUpperCase()}
            </m.button>
          ))}
        </div>

      </PopoverContent>
    </Popover>
  );
}
