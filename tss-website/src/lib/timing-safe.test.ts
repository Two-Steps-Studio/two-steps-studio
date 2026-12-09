import { describe, expect, it } from "vitest";
import { timingSafeEqualString } from "./timing-safe";

describe("timingSafeEqualString", () => {
  it("matches equal strings and nothing else", () => {
    expect(timingSafeEqualString("hasło", "hasło")).toBe(true);
    expect(timingSafeEqualString("hasło", "haslo")).toBe(false);
    expect(timingSafeEqualString("a", "aa")).toBe(false);
    expect(timingSafeEqualString("", "")).toBe(true);
  });
});
