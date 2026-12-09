import { describe, expect, it } from "vitest";
import { loginHref, safeNextPath } from "./safe-next";

describe("safeNextPath", () => {
  it("keeps a same-site path with its query", () => {
    expect(safeNextPath("/pl/games/skyward-isles?tab=1")).toBe("/pl/games/skyward-isles?tab=1");
  });

  it("refuses other hosts and tricks browsers turn into them", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com", "https://evil.com", "evil.com", "", null, undefined]) {
      expect(safeNextPath(bad)).toBe("/profile");
    }
  });
});

describe("loginHref", () => {
  it("encodes the way back", () => {
    expect(loginHref("/pl/u/kenic")).toBe("/login?next=%2Fpl%2Fu%2Fkenic");
  });
});
