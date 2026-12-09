/**
 * Storage utilities for localStorage operations
 */

/**
 * Saves a value to localStorage with error handling
 */
const setLocalStorage = (key: string, value: string) => {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(key, value);
    } catch (error) {
      console.error(`Error setting localStorage key "${key}":`, error);
    }
  }
};

const UI_KEYS = ['ui-animations', 'ui-seasonal', 'ui-snow-settle'] as const;

// Nowy klucz do filtrowania widoku sidebara (domyślnie true = pokazuj wszystkie kategorie)
export const setShowAllCategoriesStorage = (value: boolean | undefined) => {
  setLocalStorage('show-all-categories', value ?? true ? 'on' : 'off'); // domyślnie włączone=true
};

/**
 * Saves UI preference to localStorage
 */
export const setUiStorage = (key: (typeof UI_KEYS)[number], value: boolean) => {
  setLocalStorage(key, value ? 'on' : 'off');
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(UI_PREFS_EVENT));
};

/** Fired after a UI preference changes, so open pages can follow it. */
export const UI_PREFS_EVENT = 'tss:ui-prefs';

/** The "Animacje" switch in Settings. Off only when explicitly turned off. */
export const animationsOff = () => {
  try {
    return typeof window !== 'undefined' && localStorage.getItem('ui-animations') === 'off';
  } catch {
    return false;
  }
};

/** The "Śnieg osiada na stronie" switch in Settings. Off unless turned on. */
export const snowSettleOn = () => {
  try {
    return typeof window !== 'undefined' && localStorage.getItem('ui-snow-settle') === 'on';
  } catch {
    return false;
  }
};

/** The "Efekty pór roku" switch in Settings (snow in winter). On by default. */
export const seasonalOff = () => {
  try {
    return typeof window !== 'undefined' && localStorage.getItem('ui-seasonal') === 'off';
  } catch {
    return false;
  }
};
