/**
 * The desktop app (tss-desktop/, Tauri) is built and released in this repo
 * with a `desktop-v<version>` tag (tss-desktop/RELEASING.md). Publishing a
 * release copies its files to DESKTOP_FILES_REPO, which holds nothing but
 * installers and stays public, so people can download them also when this
 * repo is private. /download and /api/desktop/latest read them from there.
 * Pure helpers here, the fetches are in desktop-release-server.ts.
 */

export const DESKTOP_REPO = "Two-Steps-Studio/two-steps-studio";
export const DESKTOP_FILES_REPO = "Two-Steps-Studio/tss-releases";
export const DESKTOP_TAG_PREFIX = "desktop-v";

export type DesktopOs = "windows" | "linux";
export type DesktopFormat = "exe" | "msi" | "appimage" | "deb" | "rpm";

export interface DesktopDownload {
  os: DesktopOs;
  format: DesktopFormat;
  filename: string;
  sizeBytes: number;
  url: string;
}

export interface DesktopRelease {
  version: string;
  /** ISO 8601. */
  releasedAt: string;
  notes: string[];
  downloads: DesktopDownload[];
}

// What tauri-action uploads, in the order the page offers them. Updater
// files (.sig, latest.json, .tar.gz/.zip bundles) are not downloads.
const FORMATS: { format: DesktopFormat; os: DesktopOs; test: (name: string) => boolean }[] = [
  { format: "exe", os: "windows", test: (n) => n.endsWith("-setup.exe") },
  { format: "msi", os: "windows", test: (n) => n.endsWith(".msi") },
  { format: "appimage", os: "linux", test: (n) => n.endsWith(".AppImage") },
  { format: "deb", os: "linux", test: (n) => n.endsWith(".deb") },
  { format: "rpm", os: "linux", test: (n) => n.endsWith(".rpm") },
];

interface GitHubAsset {
  name?: unknown;
  size?: unknown;
  browser_download_url?: unknown;
}

interface GitHubRelease {
  tag_name?: unknown;
  draft?: unknown;
  prerelease?: unknown;
  published_at?: unknown;
  body?: unknown;
  assets?: unknown;
}

/** Release notes as a list: one entry per non-empty line, "- "/"* " stripped. */
function notesFrom(body: unknown): string[] {
  if (typeof body !== "string") return [];
  return body
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-*]\s+/, "").trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));
}

/**
 * The newest published desktop release from GitHub's /releases list (newest
 * first), or null. Skips drafts, prereleases, the old Electron v1.x tags and
 * releases without a single downloadable installer.
 */
export function desktopReleaseFromGitHub(releases: unknown): DesktopRelease | null {
  if (!Array.isArray(releases)) return null;
  for (const raw of releases as GitHubRelease[]) {
    if (raw.draft !== false || raw.prerelease !== false) continue;
    if (typeof raw.tag_name !== "string" || !raw.tag_name.startsWith(DESKTOP_TAG_PREFIX)) continue;
    const assets = Array.isArray(raw.assets) ? (raw.assets as GitHubAsset[]) : [];
    const downloads: DesktopDownload[] = [];
    for (const { format, os, test } of FORMATS) {
      const asset = assets.find((a) => typeof a.name === "string" && test(a.name));
      if (!asset || typeof asset.browser_download_url !== "string") continue;
      downloads.push({
        os,
        format,
        filename: asset.name as string,
        sizeBytes: typeof asset.size === "number" ? asset.size : 0,
        url: asset.browser_download_url,
      });
    }
    if (downloads.length === 0) continue;
    return {
      version: raw.tag_name.slice(DESKTOP_TAG_PREFIX.length),
      releasedAt: typeof raw.published_at === "string" ? raw.published_at : "",
      notes: notesFrom(raw.body),
      downloads,
    };
  }
  return null;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "-";
  const units = ["B", "KB", "MB", "GB"];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exponent;
  return `${value.toFixed(value >= 100 || exponent === 0 ? 0 : 1)} ${units[exponent]}`;
}
