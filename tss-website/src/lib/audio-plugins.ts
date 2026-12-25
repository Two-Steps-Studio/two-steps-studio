/**
 * Free audio plugins (VST3/AU/CLAP) on /records/plugins (kenic, 2026-12-10:
 * free for now, files from a private GitHub repo).
 *
 * The repo (PLUGINS_REPO) holds nothing but plugin releases: one release per
 * plugin version, tagged `<plugin-slug>-v<version>`, its name the plugin's
 * name, its body the description / changelog and its assets the installers.
 * The page shows the newest release of each plugin, so there is nothing to
 * sync after a release. Pure helpers here; the fetch and the download
 * redirect are in audio-plugins-server.ts.
 */

export type PluginOs = "windows" | "macos" | "linux" | "other";

export interface PluginDownload {
  /** GitHub asset id: /api/plugins/download/<id> redirects to the file. */
  id: number;
  os: PluginOs;
  filename: string;
  sizeBytes: number;
  downloads: number;
  /** Hex SHA-256 as GitHub computed it; null on files older than that feature. */
  sha256: string | null;
}

export interface AudioPlugin {
  slug: string;
  name: string;
  version: string;
  /** ISO 8601. */
  releasedAt: string;
  notes: string[];
  downloads: PluginDownload[];
  /** All versions together, as GitHub counts them. */
  totalDownloads: number;
}

const TAG_RE = /^([a-z0-9]+(?:-[a-z0-9]+)*)-v(\d+(?:\.\d+)*(?:[-+][0-9A-Za-z.-]+)?)$/;

/** "warm-tape-v1.2.0" -> { slug: "warm-tape", version: "1.2.0" }. */
export function parsePluginTag(tag: string): { slug: string; version: string } | null {
  const match = TAG_RE.exec(tag);
  return match ? { slug: match[1], version: match[2] } : null;
}

// Whole words of the file name (split on - _ . and spaces), so "WinterTape"
// is not Windows. A file matching none is still offered, as "other".
const OS_WORDS: [PluginOs, string[]][] = [
  ["macos", ["mac", "macos", "osx", "darwin", "dmg", "pkg"]],
  ["windows", ["win", "windows", "win64", "win32", "exe", "msi"]],
  ["linux", ["linux", "deb", "rpm", "appimage"]],
];

export function pluginOs(filename: string): PluginOs {
  const words = filename.toLowerCase().split(/[-_. ]+/);
  return OS_WORDS.find(([, list]) => list.some((w) => words.includes(w)))?.[0] ?? "other";
}

/** An installer, as opposed to a zip to unpack by hand: "CineView-1.3.0-win64-setup.exe". */
export function isInstaller(filename: string): boolean {
  return /\.(exe|msi|pkg|dmg)$/i.test(filename);
}

interface GitHubAsset {
  id?: unknown;
  name?: unknown;
  size?: unknown;
  download_count?: unknown;
  digest?: unknown;
}

interface GitHubRelease {
  tag_name?: unknown;
  name?: unknown;
  draft?: unknown;
  prerelease?: unknown;
  published_at?: unknown;
  body?: unknown;
  assets?: unknown;
}

function notesFrom(body: unknown): string[] {
  if (typeof body !== "string") return [];
  return body
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-*]\s+/, "").trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));
}

function sha256From(digest: unknown): string | null {
  return typeof digest === "string" ? (/^sha256:([0-9a-f]{64})$/.exec(digest)?.[1] ?? null) : null;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

function downloadsFrom(assets: unknown): PluginDownload[] {
  return (Array.isArray(assets) ? (assets as GitHubAsset[]) : [])
    .filter((a) => typeof a.id === "number" && typeof a.name === "string")
    .map((a) => ({
      id: a.id as number,
      os: pluginOs(a.name as string),
      filename: a.name as string,
      sizeBytes: num(a.size),
      downloads: num(a.download_count),
      sha256: sha256From(a.digest),
    }));
}

/**
 * One entry per plugin, newest release first, from GitHub's /releases list
 * (newest first). Skips drafts, prereleases, tags that aren't
 * `<slug>-v<version>` and releases without a file.
 */
export function pluginsFromGitHub(releases: unknown): AudioPlugin[] {
  if (!Array.isArray(releases)) return [];
  const bySlug = new Map<string, AudioPlugin>();
  for (const raw of releases as GitHubRelease[]) {
    if (raw.draft !== false || raw.prerelease !== false) continue;
    const tag = typeof raw.tag_name === "string" ? parsePluginTag(raw.tag_name) : null;
    if (!tag) continue;
    const downloads = downloadsFrom(raw.assets);
    if (downloads.length === 0) continue;
    const count = downloads.reduce((sum, d) => sum + d.downloads, 0);
    const known = bySlug.get(tag.slug);
    if (known) {
      known.totalDownloads += count;
      continue;
    }
    const name = typeof raw.name === "string" ? raw.name.replace(/\s+v?\d+(\.\d+)*\s*$/, "").trim() : "";
    bySlug.set(tag.slug, {
      slug: tag.slug,
      name: name || tag.slug,
      version: tag.version,
      releasedAt: typeof raw.published_at === "string" ? raw.published_at : "",
      notes: notesFrom(raw.body),
      downloads,
      totalDownloads: count,
    });
  }
  return [...bySlug.values()];
}

/** The asset ids the download route may hand out: files of the listed releases only. */
export function downloadableIds(plugins: AudioPlugin[]): Set<number> {
  return new Set(plugins.flatMap((p) => p.downloads.map((d) => d.id)));
}

/** What the desktop app installs (tss-desktop/src-tauri/src/plugins.rs reads this from /api/plugins). */
export interface PluginInstaller {
  assetId: number;
  size: number;
  sha256: string;
}

/** The Windows installer, or null when the app can't install the plugin: no .exe or no checksum. */
export function windowsInstaller(plugin: AudioPlugin): PluginInstaller | null {
  const file = plugin.downloads.find((d) => d.os === "windows" && /\.exe$/i.test(d.filename) && d.sha256);
  return file?.sha256 ? { assetId: file.id, size: file.sizeBytes, sha256: file.sha256 } : null;
}

/** "1.10.0" is newer than "1.9". Pre-release suffixes are ignored: the list has none. */
export function isNewerVersion(candidate: string, installed: string): boolean {
  const parts = (v: string) => v.split(/[-+]/)[0].split(".").map((n) => Number.parseInt(n, 10) || 0);
  const [a, b] = [parts(candidate), parts(installed)];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff > 0;
  }
  return false;
}
