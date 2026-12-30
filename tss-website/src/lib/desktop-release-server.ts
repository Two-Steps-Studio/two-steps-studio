import { keepFor } from "@/lib/keep-for";
import { DESKTOP_FILES_REPO, DESKTOP_REPO, desktopReleaseFromGitHub, type DesktopRelease } from "@/lib/desktop-release";

// Server-only: the client half of /download imports desktop-release.ts for
// types and formatBytes. Unauthenticated GitHub API allows 60 requests an
// hour per IP; cached for 10 minutes that is at most 12.
async function releasesOf(repo: string): Promise<unknown> {
  const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=30`, {
    // GitHub rejects API calls without a User-Agent.
    headers: { Accept: "application/vnd.github+json", "User-Agent": "twostepsstudio.gg" },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`GitHub releases of ${repo}: HTTP ${res.status}`);
  return res.json();
}

/** Until the first release is copied to the files repo, this repo's own. */
export const getDesktopRelease = keepFor(10 * 60_000, async (): Promise<DesktopRelease | null> => {
  const release = await releasesOf(DESKTOP_FILES_REPO).then(desktopReleaseFromGitHub).catch(() => null);
  return release ?? desktopReleaseFromGitHub(await releasesOf(DESKTOP_REPO));
});

/** latest.json of the newest release: what the app's updater asks for. A plain download, not counted by the API's limit. */
export const getUpdaterManifest = keepFor(60_000, async (): Promise<unknown> => {
  for (const repo of [DESKTOP_FILES_REPO, DESKTOP_REPO]) {
    const res = await fetch(`https://github.com/${repo}/releases/latest/download/latest.json`, { cache: "no-store", signal: AbortSignal.timeout(10_000) }).catch(() => null);
    if (res?.ok) return res.json();
  }
  throw new Error("No desktop release could be read");
});
