"use client";

import { ThemeProvider } from "next-themes";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { LazyMotion, MotionConfig, domAnimation } from "framer-motion";
import { Toaster } from "./ui/sonner";
import { ConfirmHost } from "./ui/confirm";
import { FormErrors } from "./native-ui/FormErrors";
import { Tooltips } from "./native-ui/Tooltips";
import { DesktopShell } from "./native-ui/DesktopShell";
import { SeasonalEffects } from "./SeasonalEffects";
import { SidebarProvider } from "@/hooks/use-sidebar";
import { ColorThemeProvider } from "@/hooks/use-color-theme";
import { AuthProvider } from "@/hooks/use-auth";
import type { Locale } from "@/lib/i18n";
import { UI_PREFS_EVENT, animationsOff } from "@/lib/storage";

// One file per language, so a visitor downloads the texts of theirs only.
// Rendered on the server too, so the first HTML is already translated.
const TRANSLATIONS = {
  pl: dynamic(() => import("./i18n/TranslationPl")),
  en: dynamic(() => import("./i18n/TranslationEn")),
};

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
  const Translation = TRANSLATIONS[locale];
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <ColorThemeProvider>
        <AuthProvider>
          <Translation>
            <SidebarProvider>
              {/* framer-motion ignores the CSS reduced-motion rule in
                  globals.css; this makes every motion component follow
                  the OS "reduce motion" setting too. */}
              {/* LazyMotion + `m` components ship only the animation
                  features used here (no layout/drag), about half of
                  framer-motion; `strict` fails loudly on a stray `motion.`. */}
              <LazyMotion features={domAnimation} strict>
                <MotionConfig reducedMotion={motionOff ? "always" : "user"}>
                  {children}
                </MotionConfig>
              </LazyMotion>
              <Toaster />
              <ConfirmHost />
              <FormErrors />
              <Tooltips />
              <DesktopShell />
              <SeasonalEffects motionOff={motionOff} />
            </SidebarProvider>
          </Translation>
        </AuthProvider>
      </ColorThemeProvider>
    </ThemeProvider>
  );
}
