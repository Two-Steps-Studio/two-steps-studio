import { describe, expect, it } from "vitest";
import { desktopBuildRefusal } from "./releases";

const base = { mainVersion: "2.1.0", published: { version: "2.0.0", releasedAt: "" }, changedFiles: 4, runs: [], drafts: [] };

describe("desktopBuildRefusal", () => {
  it("lets a new version build", () => {
    expect(desktopBuildRefusal(base)).toBeNull();
    expect(desktopBuildRefusal({ ...base, published: null })).toBeNull();
  });

  it("refuses a running build, a waiting draft and an already released version", () => {
    expect(desktopBuildRefusal({ ...base, runs: [{ status: "in_progress", conclusion: null, createdAt: "", url: "" }] })).toMatch(/trwa/);
    expect(desktopBuildRefusal({ ...base, drafts: [{ id: 1, name: "", tag: "desktop-v2.1.0", createdAt: "", url: "", assets: 3 }] })).toMatch(/Szkic/);
    expect(desktopBuildRefusal({ ...base, mainVersion: "2.0.0" })).toMatch(/podbij/);
    expect(desktopBuildRefusal({ ...base, mainVersion: "2.0.0", changedFiles: 0 })).toMatch(/nic się nie zmieniło/);
  });
});
