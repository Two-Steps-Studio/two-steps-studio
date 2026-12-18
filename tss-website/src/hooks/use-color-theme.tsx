"use client";

import { createContext, useContext, useEffect, useSyncExternalStore } from "react";

export type ColorTheme = "ocean" | "crimson" | "emerald" | "violet" | "amber";

interface ColorThemeContextType {
  theme: ColorTheme;
  setTheme: (theme: ColorTheme) => void;
}

const ColorThemeContext = createContext<ColorThemeContextType | undefined>(undefined);

// Module-level: touches only the document, nothing from component state.
function applyThemeToElement(newTheme: ColorTheme) {
  const root = document.documentElement;

  // ocean and amber are light mode themes, others are dark
  if (newTheme === "ocean" || newTheme === "amber") {
    root.classList.remove('dark');
    root.classList.add('light');
  } else {
    root.classList.remove('light');
    root.classList.add('dark');
  }
}

const COLOR_THEMES: readonly string[] = ["ocean", "crimson", "emerald", "violet", "amber"];

// The saved theme lives in localStorage; "default" is a legacy name for ocean.
function readSavedTheme(): ColorTheme {
  let savedTheme = localStorage.getItem("color-theme");
  if (savedTheme === "default") savedTheme = "ocean";
  return savedTheme && COLOR_THEMES.includes(savedTheme) ? (savedTheme as ColorTheme) : "ocean";
}

// localStorage has no change event within the same tab, so setTheme below
// notifies the providers itself.
const themeListeners = new Set<() => void>();
function subscribeToTheme(onChange: () => void) {
  themeListeners.add(onChange);
  return () => {
    themeListeners.delete(onChange);
  };
}

export function ColorThemeProvider({ children }: { children: React.ReactNode }) {
  // "ocean" on the server and during hydration, the saved theme afterwards.
  const theme = useSyncExternalStore(subscribeToTheme, readSavedTheme, () => "ocean" as const);

  useEffect(() => {
    applyThemeToElement(readSavedTheme());
  }, []);

  const setTheme = (newTheme: ColorTheme) => {
    applyThemeToElement(newTheme);
    localStorage.setItem("color-theme", newTheme);
    themeListeners.forEach((listener) => listener());
  };

  return (
    <ColorThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ColorThemeContext.Provider>
  );
}

export function useColorTheme() {
  const context = useContext(ColorThemeContext);
  if (context === undefined) {
    throw new Error("useColorTheme must be used within a ColorThemeProvider");
  }
  return context;
}
