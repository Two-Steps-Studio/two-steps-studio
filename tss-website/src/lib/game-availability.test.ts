import { describe, expect, it } from "vitest";
import { availability, nextVersion } from "./game-availability";

const current = { version: "1.0.0", executable_path: "a.exe" };

describe("availability", () => {
  it("is live only when published, public and with a version", () => {
    expect(availability({ status: "published", visibility: "public", current })).toBe("live");
    expect(availability({ status: "published", visibility: "public", current: null })).toBe("no-build");
    expect(availability({ status: "draft", visibility: "public", current })).toBe("hidden");
    expect(availability({ status: "published", visibility: "unlisted", current })).toBe("hidden");
  });
});

describe("nextVersion", () => {
  it("adds one to the last number and skips used ones", () => {
    expect(nextVersion("1.2.9", [])).toBe("1.2.10");
    expect(nextVersion("1.2.0", ["1.2.1"])).toBe("1.2.2");
    expect(nextVersion("beta", [])).toBe("");
  });
});
