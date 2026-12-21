import { DESKTOP_REPO, DESKTOP_TAG_PREFIX, desktopReleaseFromGitHub } from "@/lib/desktop-release";
import { isGithubRepo } from "@/lib/github-devlog";
import type { DraftRelease, ReleaseRepo, ReleasesOverview, WorkflowRun } from "@/lib/releases";

// Server-only. GITHUB_RELEASES_TOKEN: a fine-grained token of kenic's with
// Actions: read and write and Contents: read and write on the website repo
// and PLUGINS_REPO only. Separate from GITHUB_TOKEN (devlogs, read-only) and
// GITHUB_PLUGINS_TOKEN (downloads, read-only).

const WORKFLOW = "desktop-release.yml";

function token() {
  return process.env.GITHUB_RELEASES_TOKEN ?? "";
}

export function repoOf(which: ReleaseRepo): string | null {
  if (which === "desktop") return DESKTOP_REPO;
  const repo = process.env.PLUGINS_REPO ?? "";
  return isGithubRepo(repo) ? repo : null;
}

async function gh<T>(path: string, init?: { method: string; body?: unknown }, accept = "application/vnd.github+json"): Promise<T> {
  const res = await fetch(`https://api.github.com${path}`, {
    method: init?.method ?? "GET",
    headers: { Accept: accept, Authorization: `Bearer ${token()}`, "User-Agent": "twostepsstudio.gg", "X-GitHub-Api-Version": "2022-11-28" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`GitHub ${path}: HTTP ${res.status}`);
  return (res.status === 204 ? null : accept.includes("raw") ? await res.text() : await res.json()) as T;
}

type Release = { id: number; name: string | null; tag_name: string; draft: boolean; created_at: string; html_url: string; assets: unknown[] };
const asDraft = (r: Release): DraftRelease => ({ id: r.id, name: r.name || r.tag_name, tag: r.tag_name, createdAt: r.created_at, url: r.html_url, assets: r.assets.length });

async function drafts(repo: string, prefix = ""): Promise<DraftRelease[]> {
  const list = await gh<Release[]>(`/repos/${repo}/releases?per_page=30`);
  return list.filter((r) => r.draft && r.tag_name.startsWith(prefix)).map(asDraft);
}

async function desktopOverview(): Promise<NonNullable<ReleasesOverview["desktop"]>> {
  const [releases, conf, runs] = await Promise.all([
    gh<Release[]>(`/repos/${DESKTOP_REPO}/releases?per_page=30`),
    gh<string>(`/repos/${DESKTOP_REPO}/contents/tss-desktop/src-tauri/tauri.conf.json?ref=main`, undefined, "application/vnd.github.raw+json").catch(() => null),
    gh<{ workflow_runs: { status: string; conclusion: string | null; created_at: string; html_url: string }[] }>(
      `/repos/${DESKTOP_REPO}/actions/workflows/${WORKFLOW}/runs?per_page=3`,
    ).catch(() => ({ workflow_runs: [] })),
  ]);
  const published = desktopReleaseFromGitHub(releases);
  let mainVersion: string | null = null;
  try { mainVersion = conf ? (JSON.parse(conf).version as string) : null; } catch { /* unreadable conf: no version */ }
  let changedFiles: number | null = null;
  if (published) {
    const cmp = await gh<{ files?: { filename: string }[] }>(`/repos/${DESKTOP_REPO}/compare/${DESKTOP_TAG_PREFIX}${published.version}...main`).catch(() => null);
    changedFiles = cmp?.files ? cmp.files.filter((f) => f.filename.startsWith("tss-desktop/")).length : null;
  }
  return {
    mainVersion,
    published: published ? { version: published.version, releasedAt: published.releasedAt } : null,
    changedFiles,
    runs: runs.workflow_runs.map((r): WorkflowRun => ({ status: r.status, conclusion: r.conclusion, createdAt: r.created_at, url: r.html_url })),
    drafts: releases.filter((r) => r.draft && r.tag_name.startsWith(DESKTOP_TAG_PREFIX)).map(asDraft),
  };
}

export async function getReleasesOverview(): Promise<ReleasesOverview> {
  if (!token()) return { configured: false, desktop: null, plugins: null };
  const pluginsRepo = repoOf("plugins");
  const [desktop, plugins] = await Promise.all([
    desktopOverview().catch(() => null),
    pluginsRepo ? drafts(pluginsRepo).then((d) => ({ repo: pluginsRepo, drafts: d })).catch(() => null) : null,
  ]);
  return { configured: true, desktop, plugins };
}

export async function runDesktopBuild() {
  await gh(`/repos/${DESKTOP_REPO}/actions/workflows/${WORKFLOW}/dispatches`, { method: "POST", body: { ref: "main" } });
}

/** Publish a draft; only a draft of that repo (desktop: only desktop-v*). */
export async function publishDraft(which: ReleaseRepo, releaseId: number): Promise<string> {
  const repo = repoOf(which);
  if (!repo) throw new Error("Repo wtyczek nie jest ustawione");
  const release = await gh<Release>(`/repos/${repo}/releases/${releaseId}`);
  if (!release.draft || (which === "desktop" && !release.tag_name.startsWith(DESKTOP_TAG_PREFIX))) throw new Error("To nie jest szkic do publikacji");
  await gh(`/repos/${repo}/releases/${releaseId}`, { method: "PATCH", body: { draft: false } });
  return release.tag_name;
}
