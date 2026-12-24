// Server-side fetch for Supabase clients with a time limit on database and
// auth calls. When the Supabase database is throttled (out of memory or
// disk IO on the Nano plan, 2026-12-11) a query only fails after about a
// minute, and every page waited for it. With the limit the call fails fast
// and the page renders with the empty state its data helpers already have.
// Storage is left alone: uploads can legitimately take longer.
//
// Clients using it also set `db: { retry: false }`: supabase-js repeats a
// failed read 3 times (1, 2, 4 s apart), which turned the 8 s limit into 39 s
// and sent four times the queries to a database that was already down.
const LIMITED_PATHS = ["/rest/v1/", "/auth/v1/"];
export const SUPABASE_TIMEOUT_MS = 8_000;

// Self-hosted Supabase stands next to the website, so the server calls it
// over the home network (SUPABASE_INTERNAL_URL) instead of going out through
// Cloudflare and back. Only the request is redirected: the clients keep the
// public address, which names the session cookie and appears in file links.
export function internalUrl(
  url: string,
  publicUrl = process.env.NEXT_PUBLIC_SUPABASE_URL,
  internal = process.env.SUPABASE_INTERNAL_URL,
): string {
  if (!publicUrl || !internal) return url;
  const from = new URL(publicUrl).origin;
  return url.startsWith(`${from}/`) ? new URL(internal).origin + url.slice(from.length) : url;
}

// After this many unanswered database calls in a row, reads fail at once for
// a while: pages stay quick and the database gets room to recover. Writes
// are always tried.
export const FAILURES_TO_PAUSE = 3;
export const PAUSE_MS = 15_000;
let failures = 0;
let pausedUntil = 0;

export const supabaseFetch: typeof fetch = async (input, init) => {
  const original = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const url = internalUrl(original);
  if (url !== original) input = input instanceof Request ? new Request(url, input) : url;
  if (!LIMITED_PATHS.some((path) => url.includes(path))) return fetch(input, init);

  const timeout = AbortSignal.timeout(SUPABASE_TIMEOUT_MS);
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  if (!url.includes("/rest/v1/")) return fetch(input, { ...init, signal });

  const isRead = ["GET", "HEAD"].includes(init?.method ?? "GET");
  if (isRead && Date.now() < pausedUntil) {
    throw new DOMException("Database is not answering, read skipped", "TimeoutError");
  }
  const failed = () => {
    failures += 1;
    if (failures >= FAILURES_TO_PAUSE) pausedUntil = Date.now() + PAUSE_MS;
  };
  try {
    const res = await fetch(input, { ...init, signal });
    // 502 and up come from the gateway: the database did not answer.
    if (res.status >= 502) failed();
    else failures = 0;
    return res;
  } catch (error) {
    // A caller giving up says nothing about the database.
    if (!init?.signal?.aborted) failed();
    throw error;
  }
};
