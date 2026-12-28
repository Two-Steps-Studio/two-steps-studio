import { describe, expect, it } from "vitest";
import { localeFromPath, preferredLocale, stripLocale, withLocale } from "./i18n";

describe("i18n paths", () => {
  it("reads and strips the locale", () => {
    expect(localeFromPath("/en/games")).toBe("en");
    expect(localeFromPath("/pl")).toBe("pl");
    expect(localeFromPath("/de/games")).toBeNull();
    expect(localeFromPath("/english")).toBeNull();
    expect(stripLocale("/en/games/x")).toBe("/games/x");
    expect(stripLocale("/pl")).toBe("/");
    expect(stripLocale("/games")).toBe("/games");
  });

  it("prefixes only page paths", () => {
    expect(withLocale("/", "pl")).toBe("/pl");
    expect(withLocale("/games?x=1", "en")).toBe("/en/games?x=1");
    expect(withLocale("/?tab=1", "en")).toBe("/en?tab=1");
    expect(withLocale("/en/games", "pl")).toBe("/en/games");
    expect(withLocale("/api/stats", "pl")).toBe("/api/stats");
    expect(withLocale("/auth/callback", "pl")).toBe("/auth/callback");
    expect(withLocale("/assets/logo.png", "pl")).toBe("/assets/logo.png");
    expect(withLocale("https://discord.gg/x", "pl")).toBe("https://discord.gg/x");
    expect(withLocale("#top", "pl")).toBe("#top");
  });

  it("picks cookie, then Accept-Language, then Polish", () => {
    expect(preferredLocale("en", "pl-PL")).toBe("en");
    expect(preferredLocale(undefined, "de-DE,en;q=0.8")).toBe("en");
    expect(preferredLocale("de", "fr-FR")).toBe("en");
    expect(preferredLocale(undefined, "de-DE,pl;q=0.5")).toBe("pl");
    expect(preferredLocale(undefined, "*")).toBe("pl");
    expect(preferredLocale(undefined, null)).toBe("pl");
  });
});
