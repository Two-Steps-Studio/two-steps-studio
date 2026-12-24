// Server-only. One GitHub REST call for the admin panel; the caller brings
// its own token, because each one is limited to what that page needs.
export async function githubApi<T>(
  token: string, path: string, init?: { method: string; body?: unknown }, accept = "application/vnd.github+json",
): Promise<T> {
  const res = await fetch(`${process.env.GITHUB_API_URL || "https://api.github.com"}${path}`, {
    method: init?.method ?? "GET",
    headers: { Accept: accept, Authorization: `Bearer ${token}`, "User-Agent": "twostepsstudio.gg", "X-GitHub-Api-Version": "2022-11-28" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new GithubError(path, res.status);
  if (accept.includes("raw")) return (await res.text()) as T;
  const text = await res.text(); // 201/202/204 may have no body
  return (text ? JSON.parse(text) : null) as T;
}

export class GithubError extends Error {
  constructor(path: string, readonly status: number) {
    super(`GitHub ${path}: HTTP ${status}`);
  }
}
