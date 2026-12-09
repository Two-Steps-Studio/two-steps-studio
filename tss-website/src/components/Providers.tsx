"use client";

import { ThemeProvider } from "next-themes";
import { useEffect, useState } from "react";
import { MotionConfig } from "framer-motion";
import { Toaster } from "./ui/sonner";
import { SeasonalEffects } from "./SeasonalEffects";
import { SidebarProvider } from "@/hooks/use-sidebar";
import { ColorThemeProvider } from "@/hooks/use-color-theme";
import { TranslationProvider } from "@/hooks/use-translation";
import { AuthProvider } from "@/hooks/use-auth";
import type { Locale } from "@/lib/i18n";
import { UI_PREFS_EVENT, animationsOff } from "@/lib/storage";

// The "Animacje" switch in Settings: same effect as the OS "reduce motion"
// setting (CSS rule on html[data-motion="off"], framer-motion, city walkers).
function useMotionOff() {
  const [off, setOff] = useState(false);
  useEffect(() => {
    const sync = () => {
      const value = animationsOff();
      setOff(value);
      if (value) document.documentElement.dataset.motion = "off";
      else delete document.documentElement.dataset.motion;
    };
    sync();
    window.addEventListener(UI_PREFS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(UI_PREFS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return off;
}

export function Providers({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const motionOff = useMotionOff();
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <ColorThemeProvider>
        <AuthProvider>
          <TranslationProvider locale={locale}>
            <SidebarProvider>
              {/* framer-motion ignores the CSS reduced-motion rule in
                  globals.css; this makes every motion component follow
                  the OS "reduce motion" setting too. */}
              <MotionConfig reducedMotion={motionOff ? "always" : "user"}>
                {children}
              </MotionConfig>
              <Toaster />
              <SeasonalEffects motionOff={motionOff} />
            </SidebarProvider>
          </TranslationProvider>
        </AuthProvider>
      </ColorThemeProvider>
    </ThemeProvider>
  );
}
