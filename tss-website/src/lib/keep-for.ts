/**
 * `load`, asked at most once per `ms`. Older answers are never given out:
 * Next's own `revalidate` hands the first visitor after the time the old one,
 * however old, so on a quiet day news waited for the second visitor. When
 * `load` fails, the last good answer stands in and the next call tries again.
 */
export function keepFor<T>(ms: number, load: () => Promise<T>): () => Promise<T> {
  let good: { at: number; value: T } | null = null;
  let loading: Promise<T> | null = null;
  return async () => {
    if (good && Date.now() - good.at < ms) return good.value;
    loading ??= load()
      .then((value) => {
        good = { at: Date.now(), value };
        return value;
      })
      .finally(() => (loading = null));
    try {
      return await loading;
    } catch (error) {
      if (good) return good.value;
      throw error;
    }
  };
}
