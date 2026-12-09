import { isGithubRepo, updatesFromGitHub, type GithubUpdate } from "./github-devlog";

// Unauthenticated GitHub API allows 60 requests an hour per IP, shared with
// /download; GITHUB_TOKEN (read-only, public repos) raises that to 5000.
// Cached 30 minutes per repository. A failure shows no section, never an error page.
async function github(path: string): Promise<unknown> {
  const headers: Record<string, string> = { Accept: "application/vnd.github+json", "User-Agent": "twostepsstudio.gg" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`https://api.github.com/repos/${path}`, { headers, next: { revalidate: 1800 } });
  if (!res.ok) throw new Error(`GitHub ${path}: HTTP ${res.status}`);
  return res.json();
}

export async function getGithubUpdates(repo: string | null): Promise<GithubUpdate[]> {
  if (!repo || !isGithubRepo(repo)) return [];
  try {
    const releases = await github(`${repo}/releases?per_page=5`);
    const fromReleases = updatesFromGitHub(releases, []);
    if (fromReleases.length) return fromReleases;
    return updatesFromGitHub([], await github(`${repo}/commits?per_page=5`));
  } catch (error) {
    console.error("[github-devlog]", error instanceof Error ? error.message : error);
    return [];
  }
}
