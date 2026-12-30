// What is on the screen lives in the address, so a link shows a colleague
// the same thing and the browser's back button works.
import { useCallback, useSyncExternalStore } from "react";

const KEYS = ["q", "kind", "usage", "team", "tag", "author", "bpm", "length", "color", "sort", "collection", "view", "id"] as const;
type Key = (typeof KEYS)[number];
export type Route = Partial<Record<Key, string>>;

/** Everything that narrows the list, switched off. */
export const NO_FILTERS: Route = { q: "", kind: "", usage: "", team: "", tag: "", author: "", bpm: "", length: "", color: "", collection: "", view: "", id: "" };

const listeners = new Set<() => void>();
const announce = () => { for (const l of listeners) l(); };
window.addEventListener("popstate", announce);

function parse(search: string): Route {
  const params = new URLSearchParams(search);
  return Object.fromEntries(KEYS.flatMap((k) => (params.get(k) ? [[k, params.get(k)]] : [])));
}
let last = { search: "", route: {} as Route };
const read = () => {
  if (last.search !== location.search) last = { search: location.search, route: parse(location.search) };
  return last.route;
};

/** `replace` for typing and arrow keys, so Back does not step through every letter. */
export function go(next: Route, replace = false) {
  const query = new URLSearchParams(KEYS.flatMap((k) => (next[k] ? [[k, next[k]]] : []))).toString();
  history[replace ? "replaceState" : "pushState"](null, "", query ? `/?${query}` : "/");
  announce();
}

export function useRoute() {
  const route = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, read);
  const change = useCallback((part: Route, replace?: boolean) => go({ ...read(), ...part }, replace), []);
  return { route, change };
}

/** The part of the address that chooses assets, as the server wants it. */
export function listQuery(route: Route): string {
  const { id: _, view, ...filters } = route;
  return new URLSearchParams({ ...filters, ...(view ? { [view]: "1" } : {}) } as Record<string, string>).toString();
}
