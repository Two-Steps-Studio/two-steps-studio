"use client";

import Form from "next/form";
import { useEffect, useRef } from "react";
import { Command, Search } from "lucide-react";
import { withLocale } from "@/lib/i18n";
import { SEARCH_MAX_LENGTH } from "@/lib/search";
import { useLanguage } from "@/hooks/use-translation";

/** Top bar search: Enter opens /search?q=..., Ctrl/⌘+K jumps here from anywhere. */
export function SearchBox() {
  const { t, language } = useLanguage();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <Form action={withLocale("/search", language)} role="search" className="hidden md:flex items-center relative max-w-md w-full group">
      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-ocean-ink" size={18} aria-hidden="true" />
      <input
        ref={input}
        name="q"
        type="search"
        required
        maxLength={SEARCH_MAX_LENGTH}
        placeholder={t.nav.searchPlaceholder}
        aria-label={t.nav.searchPlaceholder}
        aria-keyshortcuts="Control+K Meta+K"
        className="w-full rounded-2xl py-2.5 pl-12 pr-12 text-sm font-medium focus:ring-2 focus:ring-[var(--color-general)]/20 transition-all outline-none bg-[var(--bg)] border border-[var(--border-color)]"
      />
      <div aria-hidden="true" className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 px-2 py-1 rounded-lg bg-black/5 dark:bg-white/10 border border-[var(--border-color)] opacity-50 group-focus-within:opacity-100 transition-opacity">
        <Command size={10} className="font-bold" />
      </div>
    </Form>
  );
}
