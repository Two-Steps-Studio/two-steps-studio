import { expect, test } from "vitest";
import { addSample, minutesLeft, speedOf, type SpeedSample } from "./download-speed";

const run = (points: [number, number][]) =>
  points.reduce<SpeedSample[]>((samples, [at, bytes]) => addSample(samples, { at, bytes }), []);

test("speed comes from the last ten seconds", () => {
  expect(speedOf(run([[0, 0], [1_000, 500]]))).toBeNull();
  expect(speedOf(run([[0, 0], [2_000, 4_000]]))).toBe(2_000);
  // Slow at first, then fast: the first half has fallen out.
  expect(speedOf(run([[0, 0], [10_000, 100], [20_000, 50_100]]))).toBe(5_000);
});

test("a stalled or restarted download has no speed", () => {
  expect(speedOf(run([[0, 700], [5_000, 700]]))).toBeNull();
  expect(speedOf(run([[0, 9_000], [3_000, 100]]))).toBeNull();
});

test("the last seconds are still a minute", () => {
  expect(minutesLeft(10, 1_000)).toBe(1);
  expect(minutesLeft(61_000, 1_000)).toBe(2);
});
