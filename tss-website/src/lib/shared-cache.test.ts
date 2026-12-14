import { describe, expect, it, vi } from "vitest";
import { sharedCache } from "./shared-cache";

describe("sharedCache", () => {
  it("loads once within the ttl and shares concurrent loads", async () => {
    const load = vi.fn(async () => 1);
    const [a, b] = await Promise.all([sharedCache("k1", 60_000, load), sharedCache("k1", 60_000, load)]);
    expect([a, b]).toEqual([1, 1]);
    expect(await sharedCache("k1", 60_000, load)).toBe(1);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("serves the last good value when a reload fails", async () => {
    await sharedCache("k2", 0, async () => "good");
    expect(await sharedCache("k2", 0, async () => { throw new Error("db down"); })).toBe("good");
  });

  it("throws when the first load fails, and retries next time", async () => {
    await expect(sharedCache("k3", 60_000, async () => { throw new Error("db down"); })).rejects.toThrow("db down");
    expect(await sharedCache("k3", 60_000, async () => 3)).toBe(3);
  });
});
