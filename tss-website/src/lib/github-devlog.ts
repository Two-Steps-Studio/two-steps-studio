// A project's GitHub repository as its devlog: releases, or the latest
// commits when it has none. Pure; the fetch lives in github-devlog-server.ts.

/** "owner/name"; keep in step with projects_github_repo_format in add-content-columns.sql. */
export const GITHUB_REPO_RE = /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/;

export function isGithubRepo(value: string): boolean {
  return GITHUB_REPO_RE.test(value);
}

export interface GithubUpdate {
  kind: "release" | "commit";
  title: string;
  url: string;
  date: string;
}

type ApiRelease = { name?: string | null; tag_name?: string; html_url?: string; published_at?: string | null; draft?: boolean };
type ApiCommit = { html_url?: string; commit?: { message?: string; author?: { date?: string } | null } };

const LIMIT = 5;
const safeUrl = (url: unknown): url is string => typeof url === "string" && url.startsWith("https://github.com/");

/** A repository with several products (an app, plugins) lists each one once,
 *  with its newest release; with a single product every release stays. */
function newestOfEach(releases: GithubUpdate[]): GithubUpdate[] {
  const product = (title: string) => title.replace(/\s*v?\d+(\.\d+)+\S*\s*$/i, "").toLowerCase();
  const seen = new Set<string>();
  const newest = releases.filter((r) => !seen.has(product(r.title)) && seen.add(product(r.title)));
  return newest.length > 1 ? newest : releases;
}

/** Releases first; commits (first line of the message) only when there are no releases. */
export function updatesFromGitHub(releases: unknown, commits: unknown): GithubUpdate[] {
  const fromReleases = (Array.isArray(releases) ? (releases as ApiRelease[]) : [])
    .filter((r) => !r.draft && r.published_at && safeUrl(r.html_url))
    .map((r) => ({ kind: "release" as const, title: (r.name || r.tag_name || "").trim(), url: r.html_url!, date: r.published_at! }))
    .filter((u) => u.title);
  if (fromReleases.length) return newestOfEach(fromReleases).slice(0, LIMIT);
  return (Array.isArray(commits) ? (commits as ApiCommit[]) : [])
    .filter((c) => safeUrl(c.html_url) && c.commit?.message && c.commit.author?.date)
    .map((c) => ({
      kind: "commit" as const,
      title: c.commit!.message!.split("\n")[0].slice(0, 120),
      url: c.html_url!,
      date: c.commit!.author!.date!,
    }))
    .slice(0, LIMIT);
}
