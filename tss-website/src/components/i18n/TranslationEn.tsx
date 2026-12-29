"use client";

import type { ReactNode } from "react";
import { TranslationProvider } from "@/hooks/use-translation";
import type { LocaleMessages } from "@/locales";
import en from "@/locales/en.json";

export default function TranslationEn({ children }: { children: ReactNode }) {
  return <TranslationProvider locale="en" messages={en as unknown as LocaleMessages}>{children}</TranslationProvider>;
}
