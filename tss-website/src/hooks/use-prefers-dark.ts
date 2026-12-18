import { useSyncExternalStore } from "react";

// The OS dark-mode preference, followed live. Both hooks return false during
// SSR and hydration, matching the light default the pages using them render
// on the server.
const DARK_QUERY = "(prefers-color-scheme: dark)";

function subscribe(onChange: () => void) {
  if (!window.matchMedia) return () => {};
  const mediaQuery = window.matchMedia(DARK_QUERY);
  mediaQuery.addEventListener("change", onChange);
  return () => mediaQuery.removeEventListener("change", onChange);
}

function prefersDark(): boolean {
  return window.matchMedia ? window.matchMedia(DARK_QUERY).matches : false;
}

const getServerSnapshot = () => false;

export function usePrefersDark() {
  return useSyncExternalStore(subscribe, prefersDark, getServerSnapshot);
}

// For the few pages that predate the color-theme system (use-color-theme.tsx):
// a saved `darkMode` localStorage value wins over the OS preference.
function legacyDarkMode(): boolean {
  const saved = localStorage.getItem("darkMode");
  if (saved === null) return prefersDark();
  try {
    return Boolean(JSON.parse(saved));
  } catch {
    // Corrupted/non-JSON value left over from a previous format.
    return false;
  }
}

export function useLegacyDarkMode() {
  return useSyncExternalStore(subscribe, legacyDarkMode, getServerSnapshot);
}
