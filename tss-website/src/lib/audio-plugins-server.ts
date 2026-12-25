import { downloadableIds, pluginsFromGitHub, type AudioPlugin } from "@/lib/audio-plugins";
import { isGithubRepo } from "@/lib/github-devlog";

// Server-only. PLUGINS_REPO ("owner/name") is a private repo, read with
// GITHUB_PLUGINS_TOKEN: a fine-grained token with read-only Contents on that
// one repo. Deliberately not GITHUB_TOKEN - the devlog reads any repo a
// project names, so a token that sees private repos there would leak them.

function config(): { repo: string; token: string } | null {
  const repo = process.env.PLUGINS_REPO ?? "";
  const token = process.env.GITHUB_PLUGINS_TOKEN ?? "";
  return isGithubRepo(repo) && token ? { repo, token } : null;
}

// GITHUB_API_URL: the e2e tests point it at their mock, as in github-api.ts.
const api = () => process.env.GITHUB_API_URL || "https://api.github.com";

const headers = (token: string, accept: string) => ({
  Accept: accept,
  Authorization: `Bearer ${token}`,
  // GitHub rejects API calls without a User-Agent.
  "User-Agent": "twostepsstudio.gg",
});

/** null when the repo is not configured; cached for 5 minutes. */
export async function getAudioPlugins(): Promise<AudioPlugin[] | null> {
  const cfg = config();
  if (!cfg) return null;
  const res = await fetch(`${api()}/repos/${cfg.repo}/releases?per_page=100`, {
    headers: headers(cfg.token, "application/vnd.github+json"),
    next: { revalidate: 300 },
  });
  if (!res.ok) throw new Error(`GitHub plugin releases: HTTP ${res.status}`);
  return pluginsFromGitHub(await res.json());
}

/**
 * A short-lived signed URL for one file of a listed plugin release, or null
 * (unknown id, draft, not configured). GitHub answers the asset download
 * with a 302 to its own storage; the file never passes through our server.
 */
export async function pluginDownloadUrl(assetId: number): Promise<string | null> {
  const cfg = config();
  if (!cfg) return null;
  const plugins = await getAudioPlugins();
  if (!plugins || !downloadableIds(plugins).has(assetId)) return null;
  const res = await fetch(`${api()}/repos/${cfg.repo}/releases/assets/${assetId}`, {
    headers: headers(cfg.token, "application/octet-stream"),
    redirect: "manual",
    cache: "no-store",
  });
  const location = res.headers.get("location");
  return res.status >= 300 && res.status < 400 && location?.startsWith("https://") ? location : null;
}
