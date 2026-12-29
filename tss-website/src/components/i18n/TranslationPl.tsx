"use client";

import type { ReactNode } from "react";
import { TranslationProvider } from "@/hooks/use-translation";
import type { LocaleMessages } from "@/locales";
import pl from "@/locales/pl.json";

export default function TranslationPl({ children }: { children: ReactNode }) {
  return <TranslationProvider locale="pl" messages={pl as unknown as LocaleMessages}>{children}</TranslationProvider>;
}
