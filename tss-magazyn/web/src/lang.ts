import { pickLang, type Lang, type Text } from "../../shared/lang.ts";

const saved = localStorage.getItem("lang");
/** Fixed until the page loads again, so texts can also be plain constants. */
export const lang: Lang = saved === "pl" || saved === "en" ? saved : pickLang(navigator.language);

export const t = (pl: string, en: string) => (lang === "pl" ? pl : en);
export const say = (text: Text) => text[lang];

export function setLang(next: Lang) {
  localStorage.setItem("lang", next);
  location.reload();
}
