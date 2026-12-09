/**
 * Where to send someone after signing in (?next=...). Only a same-site path:
 * "//evil.com" and "/\evil.com" are other hosts to a browser, and browsers
 * drop tabs/newlines from URLs, so "/\t/evil.com" would become "//evil.com".
 */
export function safeNextPath(raw: string | null | undefined, fallback = "/profile"): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return fallback;
  if (/[\\\s\u0000-\u001f\u007f]/.test(raw)) return fallback;
  return raw;
}

/** /login with a way back to the page the visitor is on. */
export function loginHref(currentPath: string): string {
  return `/login?next=${encodeURIComponent(safeNextPath(currentPath, "/"))}`;
}
