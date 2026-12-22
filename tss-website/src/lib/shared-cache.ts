// In-process cache for reads that are the same for everyone who shares the
// key. One container serves the site (docs/deploy.md), so a module-level Map
// is shared by all requests; in the browser it is shared by one tab.
// Its jobs on Supabase Free:
// - fewer queries: each key hits the database at most once per ttl, and
//   concurrent requests share one in-flight load;
// - stale when the database is down or slow (2026-12-11/12/22): the last good
//   result is served after SLOW_MS instead of holding the page;
// - after a failed load nobody asks again for FAILURE_PAUSE_MS.
// Data that depends on a person needs their id in the key.

type Entry<T> = { value?: T; at: number; loading?: Promise<T>; error?: unknown; failedAt?: number };

const store = new Map<string, Entry<unknown>>();
const MAX_KEYS = 500;
export const SLOW_MS = 1_000;
export const FAILURE_PAUSE_MS = 15_000;

function valueAfter<T>(value: T, ms: number): { promise: Promise<T>; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout>;
  const promise = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(value), ms);
  });
  return { promise, cancel: () => clearTimeout(timer) };
}

export async function sharedCache<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const entry = (store.get(key) as Entry<T> | undefined) ?? { at: 0 };
  const hasValue = "value" in entry;
  if (hasValue && Date.now() - entry.at < ttlMs) return entry.value as T;
  if (entry.failedAt !== undefined && Date.now() - entry.failedAt < FAILURE_PAUSE_MS) {
    if (hasValue) return entry.value as T;
    throw entry.error;
  }

  if (!entry.loading) {
    entry.loading = load()
      .then((value) => {
        entry.value = value;
        entry.at = Date.now();
        entry.failedAt = undefined;
        return value;
      })
      .catch((error) => {
        entry.error = error;
        entry.failedAt = Date.now();
        if ("value" in entry) return entry.value as T;
        throw error;
      })
      .finally(() => {
        entry.loading = undefined;
      });
    // Full: drop the oldest key, not everything we could still serve stale.
    if (!store.has(key) && store.size >= MAX_KEYS) store.delete(store.keys().next().value!);
    store.set(key, entry);
  }
  if (!hasValue) return entry.loading;

  const stale = valueAfter(entry.value as T, SLOW_MS);
  try {
    return await Promise.race([entry.loading, stale.promise]);
  } finally {
    stale.cancel();
  }
}
