import { createHmac, timingSafeEqual } from "node:crypto";

// Double opt-in without a pending table: the confirmation and unsubscribe
// links carry an HMAC of the address, so only the inbox owner can confirm
// or leave. A confirmation link expires; an unsubscribe link never does
// (it sits in every newsletter mail).

export const CONFIRM_TTL_MS = 48 * 60 * 60 * 1000;

type Purpose = "confirm" | "unsubscribe";

function secret(): string {
  const s = process.env.NEWSLETTER_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!s) throw new Error("NEWSLETTER_SECRET (or SUPABASE_SERVICE_ROLE_KEY) is not set");
  return s;
}

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export function newsletterToken(email: string, purpose: Purpose, issuedAt = 0): string {
  return createHmac("sha256", secret())
    .update(`newsletter:${purpose}:${normalizeEmail(email)}:${issuedAt}`)
    .digest("base64url");
}

export function verifyNewsletterToken(
  email: string,
  purpose: Purpose,
  token: string,
  issuedAt = 0,
  now = Date.now()
): boolean {
  if (purpose === "confirm" && !(issuedAt <= now && now - issuedAt <= CONFIRM_TTL_MS)) return false;
  const expected = Buffer.from(newsletterToken(email, purpose, issuedAt));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Query string for a confirmation or unsubscribe link. */
export function newsletterLinkQuery(email: string, purpose: Purpose, issuedAt = 0): string {
  const e = normalizeEmail(email);
  const params = new URLSearchParams({ e, t: newsletterToken(e, purpose, issuedAt) });
  if (purpose === "confirm") params.set("ts", String(issuedAt));
  return params.toString();
}
