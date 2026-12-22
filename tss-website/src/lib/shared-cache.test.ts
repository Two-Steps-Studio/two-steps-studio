import { afterEach, describe, expect, it, vi } from "vitest";
import { FAILURE_PAUSE_MS, SLOW_MS, sharedCache } from "./shared-cache";

describe("sharedCache", () => {
  afterEach(() => vi.useRealTimers());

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

  it("throws when the first load fails, and asks again only after the pause", async () => {
    vi.useFakeTimers();
    const load = vi.fn(async () => 3);
    await expect(sharedCache("k3", 60_000, async () => { throw new Error("db down"); })).rejects.toThrow("db down");
    await expect(sharedCache("k3", 60_000, load)).rejects.toThrow("db down");
    expect(load).not.toHaveBeenCalled();
    vi.advanceTimersByTime(FAILURE_PAUSE_MS);
    expect(await sharedCache("k3", 60_000, load)).toBe(3);
  });

  it("serves the old value when a reload is slow, then the new one", async () => {
    vi.useFakeTimers();
    await sharedCache("k4", 1_000, async () => "old");
    vi.advanceTimersByTime(1_000);
    let finish = (_: string) => {};
    const read = sharedCache("k4", 1_000, () => new Promise<string>((resolve) => { finish = resolve; }));
    await vi.advanceTimersByTimeAsync(SLOW_MS);
    expect(await read).toBe("old");
    finish("new");
    await vi.advanceTimersByTimeAsync(0);
    expect(await sharedCache("k4", 1_000, async () => "unused")).toBe("new");
  });
});
