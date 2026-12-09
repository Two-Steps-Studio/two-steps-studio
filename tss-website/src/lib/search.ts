// Site search (/search?q=...). The term goes into a PostgREST or() filter,
// where , ( ) and quotes are syntax and % _ \ are ilike wildcards, so they
// are stripped instead of escaped: nobody searches for them.

export const SEARCH_MAX_LENGTH = 50;

/** The visitor's text, cleaned for an ilike pattern; "" when nothing is left. */
export function searchTerm(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[,()"'%_\\*:]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, SEARCH_MAX_LENGTH)
    .trim();
}

/** or() filter: the term anywhere in any of the columns, case-insensitive. */
export function ilikeAny(columns: readonly string[], term: string): string {
  return columns.map((c) => `${c}.ilike.%${term}%`).join(",");
}
