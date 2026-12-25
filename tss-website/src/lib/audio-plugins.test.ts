import { describe, expect, it } from "vitest";
import { downloadableIds, isInstaller, isNewerVersion, parsePluginTag, pluginOs, pluginsFromGitHub, windowsInstaller } from "./audio-plugins";

const release = (over: Record<string, unknown> = {}) => ({
  tag_name: "warm-tape-v1.2.0",
  name: "Warm Tape v1.2.0",
  draft: false,
  prerelease: false,
  published_at: "2026-12-10T10:00:00Z",
  body: "## Zmiany\n- Mniej szumu\n* Nowy preset",
  assets: [
    { id: 11, name: "WarmTape-1.2.0-Windows-VST3.zip", size: 2048, download_count: 5 },
    { id: 12, name: "WarmTape-1.2.0-macOS.pkg", size: 4096, download_count: 3 },
  ],
  ...over,
});

describe("parsePluginTag", () => {
  it("splits slug and version", () => {
    expect(parsePluginTag("warm-tape-v1.2.0")).toEqual({ slug: "warm-tape", version: "1.2.0" });
    expect(parsePluginTag("eq-v2")).toEqual({ slug: "eq", version: "2" });
    expect(parsePluginTag("eq-v2.0.0-beta.1")).toEqual({ slug: "eq", version: "2.0.0-beta.1" });
  });
  it("rejects other tags", () => {
    expect(parsePluginTag("v1.0.0")).toBeNull();
    expect(parsePluginTag("Warm-Tape-v1")).toBeNull();
    expect(parsePluginTag("desktop-1.0")).toBeNull();
  });
});

describe("pluginOs", () => {
  it("reads whole words of the file name", () => {
    expect(pluginOs("Plug-Win64-VST3.zip")).toBe("windows");
    expect(pluginOs("Plug_setup.exe")).toBe("windows");
    expect(pluginOs("Plug-macOS-AU.zip")).toBe("macos");
    expect(pluginOs("Plug.dmg")).toBe("macos");
    expect(pluginOs("plug-linux.tar.gz")).toBe("linux");
    expect(pluginOs("WinterTape.zip")).toBe("other");
    expect(pluginOs("manual.pdf")).toBe("other");
  });
});

describe("isInstaller", () => {
  it("tells installers from zips", () => {
    expect(isInstaller("CineView-1.3.0-win64-setup.exe")).toBe(true);
    expect(isInstaller("CineView-1.3.0-win64.zip")).toBe(false);
  });
});

describe("pluginsFromGitHub", () => {
  it("keeps the newest release per plugin and sums downloads over versions", () => {
    const plugins = pluginsFromGitHub([
      release(),
      release({ tag_name: "warm-tape-v1.1.0", assets: [{ id: 1, name: "old.zip", size: 1, download_count: 10 }] }),
      release({ tag_name: "space-verb-v0.9", name: "Space Verb", assets: [{ id: 21, name: "SpaceVerb-mac.zip" }] }),
    ]);
    expect(plugins.map((p) => p.slug)).toEqual(["warm-tape", "space-verb"]);
    const [warm] = plugins;
    expect(warm).toMatchObject({ name: "Warm Tape", version: "1.2.0", totalDownloads: 18 });
    expect(warm.notes).toEqual(["Mniej szumu", "Nowy preset"]);
    expect(warm.downloads.map((d) => d.os)).toEqual(["windows", "macos"]);
    expect(plugins[1].downloads[0]).toMatchObject({ id: 21, sizeBytes: 0, downloads: 0 });
  });

  it("skips drafts, prereleases, foreign tags and releases without files", () => {
    expect(
      pluginsFromGitHub([
        release({ draft: true }),
        release({ prerelease: true }),
        release({ tag_name: "v1.0.0" }),
        release({ assets: [] }),
      ])
    ).toEqual([]);
    expect(pluginsFromGitHub(null)).toEqual([]);
  });

  it("falls back to the slug when the release has no name", () => {
    expect(pluginsFromGitHub([release({ name: null })])[0].name).toBe("warm-tape");
  });

  it("only listed files are downloadable", () => {
    const ids = downloadableIds(pluginsFromGitHub([release(), release({ draft: true, assets: [{ id: 99, name: "x.zip" }] })]));
    expect([...ids]).toEqual([11, 12]);
  });
});

describe("windowsInstaller", () => {
  const sha = "a".repeat(64);
  const installer = (name: string, digest: unknown) =>
    windowsInstaller(pluginsFromGitHub([release({ assets: [{ id: 5, name: "Tape-1.2.0-win64.zip", size: 1, digest: `sha256:${sha}` }, { id: 6, name, size: 9, digest }] })])[0]);

  it("is the .exe with GitHub's checksum, not the zip", () => {
    expect(installer("Tape-1.2.0-win64-setup.exe", `sha256:${sha}`)).toEqual({ assetId: 6, size: 9, sha256: sha });
  });
  it("is null without a checksum the app can verify", () => {
    for (const digest of [undefined, null, "sha256:abc", `md5:${sha}`]) {
      expect(installer("Tape-1.2.0-win64-setup.exe", digest)).toBeNull();
    }
    expect(installer("Tape-1.2.0-macOS.pkg", `sha256:${sha}`)).toBeNull();
  });
});

describe("isNewerVersion", () => {
  it("compares numbers, not text", () => {
    expect(isNewerVersion("1.10.0", "1.9.0")).toBe(true);
    expect(isNewerVersion("1.3.0", "1.3.0")).toBe(false);
    expect(isNewerVersion("1.3", "1.3.0")).toBe(false);
    expect(isNewerVersion("1.3.0", "1.3.1")).toBe(false);
    expect(isNewerVersion("2", "1.9.9")).toBe(true);
  });
});
