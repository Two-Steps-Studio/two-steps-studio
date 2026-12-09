import { describe, expect, it } from "vitest";
import { ALLOWED_AUDIO_TYPES, ALLOWED_IMAGE_TYPES, ALLOWED_VIDEO_TYPES, extensionForMime, storagePathSegment } from "./storage-constants";

describe("extensionForMime", () => {
  it("has an extension for every allowed upload type", () => {
    for (const mime of [...ALLOWED_IMAGE_TYPES, ...ALLOWED_AUDIO_TYPES, ...ALLOWED_VIDEO_TYPES]) {
      expect(extensionForMime(mime)).toMatch(/^[a-z0-9]+$/);
    }
  });

  it("rejects types outside the allow-list", () => {
    expect(() => extensionForMime("text/html")).toThrow();
    expect(() => extensionForMime("image/svg+xml")).toThrow();
  });
});

describe("storagePathSegment", () => {
  it("accepts ids and the temp sentinel", () => {
    expect(storagePathSegment("42")).toBe("42");
    expect(storagePathSegment("temp")).toBe("temp");
  });

  it("rejects anything that could leave its folder", () => {
    for (const bad of ["1/../2", "..", "a/b", "", "x".repeat(65), "1 2"]) {
      expect(() => storagePathSegment(bad)).toThrow();
    }
  });
});
