import { afterEach, describe, expect, it, vi } from "vitest";
import { checkRateLimit, getSanitizedClientIp, resetRateLimit } from "./api-rate-limit";

const headers = (h: Record<string, string>) => ({
  headers: { get: (name: string) => h[name.toLowerCase()] ?? null },
});

describe("checkRateLimit", () => {
  afterEach(() => {
    vi.useRealTimers();
    resetRateLimit("t:a");
    resetRateLimit("t:b");
  });

  it("allows up to the limit, then denies with a Retry-After", () => {
    for (let i = 0; i < 5; i++) expect(checkRateLimit("t:a", "contact").allowed).toBe(true);
    const denied = checkRateLimit("t:a", "contact");
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfter).toBeGreaterThan(0);
    expect(denied.retryAfter).toBeLessThanOrEqual(600);
  });

  it("keeps separate buckets per identifier", () => {
    for (let i = 0; i < 5; i++) checkRateLimit("t:a", "admin");
    expect(checkRateLimit("t:a", "admin").allowed).toBe(false);
    expect(checkRateLimit("t:b", "admin").allowed).toBe(true);
  });

  it("opens again once the window has passed", () => {
    vi.useFakeTimers();
    for (let i = 0; i < 5; i++) checkRateLimit("t:a", "admin");
    expect(checkRateLimit("t:a", "admin").allowed).toBe(false);
    vi.advanceTimersByTime(60_000);
    expect(checkRateLimit("t:a", "admin").allowed).toBe(true);
  });
});

describe("getSanitizedClientIp", () => {
  it("prefers Cloudflare's CF-Connecting-IP over a caller-supplied X-Forwarded-For", () => {
    expect(getSanitizedClientIp(headers({ "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "1.1.1.1" }))).toBe("203.0.113.7");
  });

  it("accepts IPv6", () => {
    expect(getSanitizedClientIp(headers({ "cf-connecting-ip": "2001:db8::1" }))).toBe("2001:db8::1");
  });

  it("ignores values that are not IP addresses", () => {
    expect(getSanitizedClientIp(headers({ "cf-connecting-ip": "evil", "x-forwarded-for": "also-evil, 1.1.1.1" }))).toBe("unknown");
    expect(getSanitizedClientIp(headers({ "x-real-ip": " 198.51.100.2 " }))).toBe("198.51.100.2");
  });
});
