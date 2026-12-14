// In-process cache for public reads that are the same for every visitor.
// One container serves the site (docs/deploy.md), so a module-level Map is
// shared by all requests. Two jobs on Supabase Free:
// - fewer queries: each key hits the database at most once per ttl, and
//   concurrent requests share one in-flight load;
// - stale on error: when the database is down or slow (2026-12-11/12) the
//   last good result is served instead of an empty page.
// Only for data that does not depend on the visitor or their session.

type Entry<T> = { value?: T; at: number; loading?: Promise<T> };

const store = new Map<string, Entry<unknown>>();
const MAX_KEYS = 500;

export async function sharedCache<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const entry = (store.get(key) as Entry<T> | undefined) ?? { at: 0 };
  if ("value" in entry && Date.now() - entry.at < ttlMs) return entry.value as T;
  if (entry.loading) return entry.loading;

  entry.loading = load()
    .then((value) => {
      entry.value = value;
      entry.at = Date.now();
      return value;
    })
    .catch((error) => {
      if ("value" in entry) return entry.value as T;
      throw error;
    })
    .finally(() => {
      entry.loading = undefined;
    });
  if (!store.has(key) && store.size >= MAX_KEYS) store.clear();
  store.set(key, entry);
  return entry.loading;
}
