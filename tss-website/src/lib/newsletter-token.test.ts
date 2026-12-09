import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONFIRM_TTL_MS, newsletterLinkQuery, newsletterToken, verifyNewsletterToken } from "./newsletter-token";

describe("newsletter tokens", () => {
  beforeEach(() => vi.stubEnv("NEWSLETTER_SECRET", "test-secret"));
  afterEach(() => vi.unstubAllEnvs());

  it("accepts its own unsubscribe token, case and spaces in the address ignored", () => {
    const t = newsletterToken("Ala@Example.com ", "unsubscribe");
    expect(verifyNewsletterToken("ala@example.com", "unsubscribe", t)).toBe(true);
  });

  it("rejects a token for another address, another purpose or another secret", () => {
    const t = newsletterToken("ala@example.com", "unsubscribe");
    expect(verifyNewsletterToken("ola@example.com", "unsubscribe", t)).toBe(false);
    expect(verifyNewsletterToken("ala@example.com", "confirm", t, Date.now())).toBe(false);
    vi.stubEnv("NEWSLETTER_SECRET", "other");
    expect(verifyNewsletterToken("ala@example.com", "unsubscribe", t)).toBe(false);
  });

  it("lets a confirmation link expire, and refuses one from the future", () => {
    const now = 1_800_000_000_000;
    const t = newsletterToken("ala@example.com", "confirm", now);
    expect(verifyNewsletterToken("ala@example.com", "confirm", t, now, now + CONFIRM_TTL_MS)).toBe(true);
    expect(verifyNewsletterToken("ala@example.com", "confirm", t, now, now + CONFIRM_TTL_MS + 1)).toBe(false);
    expect(verifyNewsletterToken("ala@example.com", "confirm", t, now, now - 1)).toBe(false);
  });

  it("builds a link query that verifies", () => {
    const q = new URLSearchParams(newsletterLinkQuery("Ala@example.com", "confirm", 1000));
    expect(q.get("e")).toBe("ala@example.com");
    expect(verifyNewsletterToken(q.get("e")!, "confirm", q.get("t")!, Number(q.get("ts")), 2000)).toBe(true);
  });
});
