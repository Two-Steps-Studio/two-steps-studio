import { describe, expect, it } from "vitest";
import { smallAvatarUrl, toProxiedAvatarUrl } from "./discord-avatar";

const HASH = "https://cdn.discordapp.com/avatars/123/5c0e8b9a";

describe("smallAvatarUrl", () => {
  it("asks Discord for a small WebP, whatever was saved", () => {
    for (const saved of [HASH, `${HASH}.png`, `${HASH}.png?size=256`, `${HASH}.webp?size=1024`]) {
      expect(smallAvatarUrl(saved)).toBe(`${HASH}.webp?size=128`);
    }
    expect(smallAvatarUrl(`${HASH}.png`, 256)).toBe(`${HASH}.webp?size=256`);
  });

  it("leaves animated avatars and other addresses alone", () => {
    for (const url of ["https://cdn.discordapp.com/avatars/123/a_5c0e.gif", "https://cdn.discordapp.com/embed/avatars/0.png", "https://x.supabase.co/storage/v1/a.png"]) {
      expect(smallAvatarUrl(url)).toBe(url);
    }
    expect(smallAvatarUrl(null)).toBeUndefined();
  });
});

describe("toProxiedAvatarUrl", () => {
  it("proxies the small picture", () => {
    expect(toProxiedAvatarUrl(`${HASH}.png`)).toBe(`/api/avatar-proxy?url=${encodeURIComponent(`${HASH}.webp?size=128`)}`);
  });
});
