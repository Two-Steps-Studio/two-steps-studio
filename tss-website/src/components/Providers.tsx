"use client";

import { ThemeProvider } from "next-themes";
import { MotionConfig } from "framer-motion";
import { Toaster } from "./ui/sonner";
import { SidebarProvider } from "@/hooks/use-sidebar";
import { ColorThemeProvider } from "@/hooks/use-color-theme";
import { TranslationProvider } from "@/hooks/use-translation";
import { AuthProvider } from "@/hooks/use-auth";
import type { Locale } from "@/lib/i18n";

export function Providers({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <ColorThemeProvider>
        <AuthProvider>
          <TranslationProvider locale={locale}>
            <SidebarProvider>
              {/* framer-motion ignores the CSS reduced-motion rule in
                  globals.css; this makes every motion component follow
                  the OS "reduce motion" setting too. */}
              <MotionConfig reducedMotion="user">
                {children}
              </MotionConfig>
              <Toaster />
            </SidebarProvider>
          </TranslationProvider>
        </AuthProvider>
      </ColorThemeProvider>
    </ThemeProvider>
  );
}
