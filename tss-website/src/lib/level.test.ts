import { describe, expect, it } from "vitest";
import { levelFromXp } from "./level";

describe("levelFromXp", () => {
  it("starts at level 0 and follows the bot's curve", () => {
    expect(levelFromXp(0)).toEqual({ level: 0, nextLevelXp: 100, progress: 0 });
    expect(levelFromXp(50).progress).toBeCloseTo(0.5);
    expect(levelFromXp(100).level).toBe(1);
    expect(levelFromXp(400)).toEqual({ level: 2, nextLevelXp: 900, progress: 0 });
    expect(levelFromXp(650).progress).toBeCloseTo(0.5);
  });

  it("treats missing or negative xp as 0", () => {
    expect(levelFromXp(-5).level).toBe(0);
    expect(levelFromXp(NaN).level).toBe(0);
  });
});
