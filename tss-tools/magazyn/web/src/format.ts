import type { FileInfo } from "../../shared/api.ts";
import { formatSize } from "../../shared/catalog.ts";
import { lang } from "./lang.ts";

export function time(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const rest = String(s % 60).padStart(2, "0");
  return s < 3600 ? `${Math.floor(s / 60)}:${rest}` : `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${rest}`;
}
export const length = (seconds: number) => (seconds < 10 ? `${seconds.toLocaleString(lang, { maximumFractionDigits: 1 })} s` : time(seconds));

export const number = (n: number) => n.toLocaleString(lang);

export const size = (bytes: number) => formatSize(bytes, lang);

/** 1 zasób, 2 zasoby, 5 zasobów */
function polish(n: number, one: string, few: string, many: string): string {
  const last = n % 10;
  const word = n === 1 ? one : last >= 2 && last <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;
  return `${number(n)} ${word}`;
}
/** Polish has three forms, English two. */
export const plural = (n: number, pl: [string, string, string], en: [string, string]) =>
  (lang === "pl" ? polish(n, ...pl) : `${number(n)} ${en[n === 1 ? 0 : 1]}`);
export const assets = (n: number) => plural(n, ["zasób", "zasoby", "zasobów"], ["asset", "assets"]);
export const files = (n: number) => plural(n, ["plik", "pliki", "plików"], ["file", "files"]);

/** British dates: day first and 24 hours, as in Polish. */
const DATES = lang === "pl" ? "pl-PL" : "en-GB";
const DATE = new Intl.DateTimeFormat(DATES, { day: "numeric", month: "short", year: "numeric" });
const DATE_TIME = new Intl.DateTimeFormat(DATES, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const date = (iso: string) => DATE.format(new Date(iso));
export const dateTime = (iso: string) => DATE_TIME.format(new Date(iso));

/** The one fact worth showing next to a file: how long, how big, how detailed. */
export function headline(info: FileInfo): string {
  if (info.seconds) return info.bpm ? `${length(info.seconds)}, ${info.bpm} BPM` : length(info.seconds);
  if (info.width && info.height) return `${info.width} × ${info.height}`;
  if (info.triangles) return plural(info.triangles, ["trójkąt", "trójkąty", "trójkątów"], ["triangle", "triangles"]);
  return "";
}
