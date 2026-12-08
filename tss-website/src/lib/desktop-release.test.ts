import { describe, expect, it } from "vitest";
import { desktopReleaseFromGitHub } from "./desktop-release";

const asset = (name: string, size = 1000) => ({
  name,
  size,
  browser_download_url: `https://github.com/Two-Steps-Studio/two-steps-studio/releases/download/x/${encodeURIComponent(name)}`,
});

const release = (tag: string, names: string[], extra: Record<string, unknown> = {}) => ({
  tag_name: tag,
  draft: false,
  prerelease: false,
  published_at: "2026-12-10T10:00:00Z",
  body: "## Zmiany\n- Menedżer gier\n* Tryb offline\n\n",
  assets: names.map((n) => asset(n)),
  ...extra,
});

const TAURI = [
  "Two Steps Studio_2.0.0_x64-setup.exe",
  "Two Steps Studio_2.0.0_x64-setup.exe.sig",
  "Two Steps Studio_2.0.0_x64_en-US.msi",
  "two-steps-studio_2.0.0_amd64.AppImage",
  "two-steps-studio_2.0.0_amd64.AppImage.tar.gz",
  "two-steps-studio_2.0.0_amd64.deb",
  "latest.json",
];

describe("desktopReleaseFromGitHub", () => {
  it("takes the newest desktop-v release and only real installers, in page order", () => {
    const r = desktopReleaseFromGitHub([release("desktop-v2.0.0", TAURI), release("v1.0.3", ["two-steps-studio-1.0.3-x64.exe"])]);
    expect(r?.version).toBe("2.0.0");
    expect(r?.downloads.map((d) => `${d.os}/${d.format}`)).toEqual(["windows/exe", "windows/msi", "linux/appimage", "linux/deb"]);
    expect(r?.notes).toEqual(["Menedżer gier", "Tryb offline"]);
  });

  it("ignores the old Electron releases, drafts and prereleases", () => {
    expect(desktopReleaseFromGitHub([release("v1.0.3", ["two-steps-studio-1.0.3-x64.exe"])])).toBeNull();
    expect(desktopReleaseFromGitHub([release("desktop-v2.1.0", TAURI, { draft: true }), release("desktop-v2.0.0-beta", TAURI, { prerelease: true })])).toBeNull();
  });

  it("skips a release that has no installer yet (assets still uploading)", () => {
    const r = desktopReleaseFromGitHub([release("desktop-v2.1.0", ["latest.json"]), release("desktop-v2.0.0", TAURI)]);
    expect(r?.version).toBe("2.0.0");
  });

  it("survives a GitHub error body", () => {
    expect(desktopReleaseFromGitHub({ message: "API rate limit exceeded" })).toBeNull();
  });
});
