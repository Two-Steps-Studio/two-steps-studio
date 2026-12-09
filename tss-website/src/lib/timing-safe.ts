import crypto from "node:crypto";

/**
 * Constant-time string comparison for secrets (admin console password,
 * etc). `a !== b` short-circuits at the first differing character, which
 * makes response time leak how many leading characters of a guess are
 * correct. Both sides are hashed first, so crypto.timingSafeEqual gets
 * equal-length buffers and neither the length nor the contents leak.
 */
export function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = crypto.createHash("sha256").update(a).digest();
  const bufB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(bufA, bufB);
}
