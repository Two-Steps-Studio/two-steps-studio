import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { keepFor } from "./keep-for";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("asks once per period and never gives an older answer", async () => {
  const load = vi.fn().mockResolvedValueOnce("2.4.0").mockResolvedValueOnce("2.5.0");
  const get = keepFor(60_000, load);
  expect(await Promise.all([get(), get()])).toEqual(["2.4.0", "2.4.0"]);
  vi.advanceTimersByTime(59_000);
  expect(await get()).toBe("2.4.0");
  expect(load).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(24 * 3_600_000);
  expect(await get()).toBe("2.5.0");
});

it("keeps the last good answer while loading fails", async () => {
  const load = vi.fn().mockRejectedValueOnce(new Error("no")).mockResolvedValueOnce("a").mockRejectedValueOnce(new Error("no")).mockResolvedValueOnce("b");
  const get = keepFor(1000, load);
  await expect(get()).rejects.toThrow("no");
  expect(await get()).toBe("a");
  vi.advanceTimersByTime(1000);
  expect(await get()).toBe("a");
  expect(await get()).toBe("b");
});
