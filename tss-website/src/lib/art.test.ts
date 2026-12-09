import { describe, expect, it, vi } from "vitest";

describe("artSrc", () => {
  it("serves the coloured file when one exists, line art otherwise", async () => {
    vi.doMock("./art-manifest.json", () => ({ default: { "island-games": "webp" } }));
    const { artSrc } = await import("./art");
    expect(artSrc("island-games")).toBe("/art/color/island-games.webp");
    expect(artSrc("island-dev")).toBe("/art/lineart/island-dev.svg");
  });

  it("tells whether a coloured file exists", async () => {
    vi.resetModules();
    vi.doMock("./art-manifest.json", () => ({ default: { "sprite-records": "png" } }));
    const { hasColor } = await import("./art");
    expect(hasColor("sprite-records")).toBe(true);
    expect(hasColor("sprite-games")).toBe(false);
  });
});
