import { DESKTOP_REPO, desktopReleaseFromGitHub, type DesktopRelease } from "@/lib/desktop-release";

// Server-only: the client half of /download imports desktop-release.ts for
// types and formatBytes. Unauthenticated GitHub API allows 60 requests an
// hour per IP; cached for 10 minutes that is at most 6.
export async function getDesktopRelease(): Promise<DesktopRelease | null> {
  const res = await fetch(`https://api.github.com/repos/${DESKTOP_REPO}/releases?per_page=30`, {
    // GitHub rejects API calls without a User-Agent.
    headers: { Accept: "application/vnd.github+json", "User-Agent": "twostepsstudio.gg" },
    next: { revalidate: 600 },
  });
  if (!res.ok) throw new Error(`GitHub releases: HTTP ${res.status}`);
  return desktopReleaseFromGitHub(await res.json());
}
