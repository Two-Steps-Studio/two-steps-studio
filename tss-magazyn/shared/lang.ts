// Everything a person reads exists in Polish and in English, side by side,
// so a text cannot be added in one language only.
export type Lang = "pl" | "en";
export type Text = Record<Lang, string>;
export const both = (pl: string, en: string): Text => ({ pl, en });

/** From a browser's list of languages: Polish for Polish people and for a browser that says nothing, English for the rest. */
export const pickLang = (languages: string | null | undefined): Lang => (!languages || /^\s*pl\b/i.test(languages) ? "pl" : "en");
