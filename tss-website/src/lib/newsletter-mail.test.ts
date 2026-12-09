import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildNewsletterMail } from "./newsletter-mail";
import { verifyNewsletterToken } from "./newsletter-token";

describe("buildNewsletterMail", () => {
  beforeEach(() => vi.stubEnv("NEWSLETTER_SECRET", "test-secret"));
  afterEach(() => vi.unstubAllEnvs());

  const entry = { slug: "devlog-1", title: "Mosty <i>z lin</i>", title_en: "Rope bridges", content: "Jak powstały mosty." };

  it("links the entry and escapes its title", () => {
    const m = buildNewsletterMail(entry, "ala@example.com", "https://twostepsstudio.gg");
    expect(m.html).toContain("https://twostepsstudio.gg/pl/journal/devlog-1");
    expect(m.html).toContain("Mosty &lt;i&gt;z lin&lt;/i&gt;");
    expect(m.html).toContain("Rope bridges");
    expect(m.text).toContain("Jak powstały mosty.");
  });

  it("gives each subscriber their own working one-click unsubscribe link", () => {
    const m = buildNewsletterMail(entry, "ala@example.com", "https://twostepsstudio.gg");
    const url = new URL(m.headers!["List-Unsubscribe"].slice(1, -1));
    expect(url.pathname).toBe("/api/newsletter/unsubscribe");
    expect(verifyNewsletterToken(url.searchParams.get("e")!, "unsubscribe", url.searchParams.get("t")!)).toBe(true);
    expect(m.headers!["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    const other = buildNewsletterMail(entry, "ola@example.com", "https://twostepsstudio.gg");
    expect(other.headers!["List-Unsubscribe"]).not.toBe(m.headers!["List-Unsubscribe"]);
  });
});
