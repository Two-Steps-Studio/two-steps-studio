// Server-side fetch for Supabase clients with a time limit on database and
// auth calls. When the Supabase database is throttled (out of memory or
// disk IO on the Nano plan, 2026-12-11) a query only fails after about a
// minute, and every page waited for it. With the limit the call fails fast
// and the page renders with the empty state its data helpers already have.
// Storage is left alone: uploads can legitimately take longer.
const LIMITED_PATHS = ["/rest/v1/", "/auth/v1/"];
export const SUPABASE_TIMEOUT_MS = 8_000;

export const supabaseFetch: typeof fetch = (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (!LIMITED_PATHS.some((path) => url.includes(path))) return fetch(input, init);
  const timeout = AbortSignal.timeout(SUPABASE_TIMEOUT_MS);
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  return fetch(input, { ...init, signal });
};
