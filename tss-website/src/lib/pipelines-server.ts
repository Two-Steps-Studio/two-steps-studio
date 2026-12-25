import { DESKTOP_REPO } from "@/lib/desktop-release";
import { githubApi, GithubError } from "@/lib/github-api";
import { isGithubRepo } from "@/lib/github-devlog";
import { isRunnable, reviewWorkflow, runState, runStats, setupNote, siteVersion, WORKFLOW_PATH, type FailedJob, type Pipeline, type PipelineRepo, type PipelineRun, type SiteDiff, type SiteVersion } from "@/lib/pipelines";

// Server-only. GITHUB_PIPELINES_TOKEN: fine-grained, owned by the studio's
// organization, with Actions, Contents, Pull requests and Workflows: read and
// write. The page shows every repository the token can see, so a new one
// appears by itself. PIPELINES_EXTRA_REPOS adds repositories of other owners.

const ORG = DESKTOP_REPO.split("/")[0];
const CACHE_MS = 20_000;

export const pipelinesToken = () => process.env.GITHUB_PIPELINES_TOKEN ?? "";
const gh = <T>(path: string, init?: { method: string; body?: unknown }, accept?: string) => githubApi<T>(pipelinesToken(), path, init, accept);

type Repo = { full_name: string; private: boolean; archived: boolean; fork: boolean; default_branch: string; html_url: string };
type Run = {
  id: number; workflow_id: number; status: string; conclusion: string | null; head_branch: string | null; event: string;
  run_started_at: string; updated_at: string; html_url: string;
};

const asRun = (r: Run): PipelineRun => ({
  id: r.id, status: r.status, conclusion: r.conclusion, branch: r.head_branch ?? "", event: r.event, startedAt: r.run_started_at,
  seconds: Math.max(0, Math.round((Date.parse(r.updated_at) - Date.parse(r.run_started_at)) / 1000)), url: r.html_url,
});

async function listRepos(): Promise<Repo[]> {
  const extra = (process.env.PIPELINES_EXTRA_REPOS ?? "").split(",").map((r) => r.trim()).filter(isGithubRepo);
  const [own, others] = await Promise.all([
    gh<Repo[]>(`/orgs/${ORG}/repos?per_page=100&sort=pushed`),
    Promise.all(extra.map((r) => gh<Repo>(`/repos/${r}`).catch(() => null))),
  ]);
  return [...own, ...others.filter((r): r is Repo => !!r)].filter((r) => !r.archived && !r.fork);
}

// Files don't change under the same blob id, so each is read and reviewed once.
const reviews = new Map<string, Pick<Pipeline, "runnable" | "problems" | "tips">>();

async function reviewFile(repo: string, path: string, sha: string) {
  const key = `${repo}@${sha}`;
  const known = reviews.get(key);
  if (known) return known;
  const text = await gh<string>(`/repos/${repo}/git/blobs/${sha}`, undefined, "application/vnd.github.raw+json");
  const findings = reviewWorkflow(text);
  const review = {
    runnable: isRunnable(text),
    problems: findings.filter((f) => f.level === "problem").length,
    tips: findings.filter((f) => f.level === "tip").length,
  };
  if (reviews.size > 500) reviews.clear();
  reviews.set(key, review);
  return review;
}

type Job = { name: string; conclusion: string | null; html_url: string; steps?: { name: string; conclusion: string | null }[] };
const readJobs = async (repo: string, runId: number) =>
  (await gh<{ jobs: Job[] }>(`/repos/${repo}/actions/runs/${runId}/jobs?per_page=100`)).jobs;

// A successful run doesn't change, so its jobs are read once.
const setups = new Map<number, string | null>();

async function readSetup(repo: string, run: PipelineRun | undefined): Promise<string | null> {
  if (!run || runState(run) !== "ok") return null;
  const known = setups.get(run.id);
  if (known !== undefined) return known;
  try {
    const jobs = await readJobs(repo, run.id);
    const note = setupNote(jobs.flatMap((j) => (j.steps ?? []).filter((s) => s.conclusion === "success").map((s) => s.name)));
    if (setups.size > 500) setups.clear();
    setups.set(run.id, note);
    return note;
  } catch (error) { // the list is worth showing without it
    console.error("[pipelines]", error);
    return null;
  }
}

async function readRepo(r: Repo): Promise<PipelineRepo> {
  const base = { repo: r.full_name, isPrivate: r.private, branch: r.default_branch, url: r.html_url };
  try {
    const [{ workflows }, { workflow_runs }, files] = await Promise.all([
      gh<{ workflows: { id: number; name: string; path: string; state: string }[] }>(`/repos/${r.full_name}/actions/workflows?per_page=100`),
      gh<{ workflow_runs: Run[] }>(`/repos/${r.full_name}/actions/runs?per_page=100`),
      gh<{ path: string; sha: string }[]>(`/repos/${r.full_name}/contents/.github/workflows`).catch((error) => {
        if (error instanceof GithubError && error.status === 404) return [];
        throw error;
      }),
    ]);
    // GitHub also lists workflows that only exist on a branch or were
    // deleted, and its own (Dependabot); the panel shows files on main.
    const pipelines = await Promise.all(files.filter((f) => WORKFLOW_PATH.test(f.path)).map(async (file): Promise<Pipeline | null> => {
      const w = workflows.find((x) => x.path === file.path);
      if (!w) return null;
      const runs = workflow_runs.filter((run) => run.workflow_id === w.id).map(asRun);
      const main = runs.filter((run) => run.branch === r.default_branch && run.event !== "pull_request");
      const latest = (main.length ? main : runs).slice(0, 5);
      const [review, setup] = await Promise.all([reviewFile(r.full_name, file.path, file.sha), readSetup(r.full_name, latest[0])]);
      return { id: w.id, name: w.name, path: w.path, enabled: w.state === "active", runs: latest, stats: runStats(runs), setup, ...review };
    }));
    return { ...base, readable: true, pipelines: pipelines.filter((p): p is Pipeline => !!p) };
  } catch (error) {
    console.error("[pipelines]", error);
    return { ...base, readable: false, pipelines: [] };
  }
}

let cache: { at: number; repos: Promise<PipelineRepo[]> } | null = null;

export function getPipelines(): Promise<PipelineRepo[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.repos;
  const repos = listRepos().then((list) => Promise.all(list.map(readRepo)));
  cache = { at: Date.now(), repos };
  repos.catch(() => { cache = null; });
  return repos;
}

/** TSS_COMMIT is set by scripts/nas-update.sh when it builds the site. */
export async function getSiteVersion(): Promise<SiteVersion | null> {
  const commit = process.env.TSS_COMMIT;
  try {
    return siteVersion(commit ? await gh<SiteDiff>(`/repos/${DESKTOP_REPO}/compare/${commit}...main`) : null, Date.now());
  } catch (error) { // the pipelines are worth showing without it
    console.error("[pipelines]", error);
    return null;
  }
}

/** The repository, only if it is one the page shows. */
export async function findRepo(name: unknown): Promise<PipelineRepo | null> {
  return (await getPipelines()).find((r) => r.repo === name) ?? null;
}

export async function readWorkflow(repo: PipelineRepo, path: string): Promise<{ text: string; sha: string }> {
  const file = await gh<{ content: string; sha: string }>(`/repos/${repo.repo}/contents/${path}?ref=${encodeURIComponent(repo.branch)}`);
  return { text: Buffer.from(file.content, "base64").toString("utf8"), sha: file.sha };
}

/** The jobs that failed in a run and the step each one stopped at. */
export async function failedJobs(repo: PipelineRepo, runId: number): Promise<FailedJob[]> {
  return (await readJobs(repo.repo, runId)).filter((j) => j.conclusion === "failure" || j.conclusion === "timed_out")
    .map((j) => ({ name: j.name, step: j.steps?.find((s) => s.conclusion === "failure")?.name ?? null, url: j.html_url }));
}

async function change(path: string, method: string, body?: unknown) {
  await gh(path, { method, body });
  cache = null;
}

export const runPipeline = (repo: PipelineRepo, id: number) =>
  change(`/repos/${repo.repo}/actions/workflows/${id}/dispatches`, "POST", { ref: repo.branch });
export const rerunFailed = (repo: PipelineRepo, runId: number) => change(`/repos/${repo.repo}/actions/runs/${runId}/rerun-failed-jobs`, "POST");
export const cancelRun = (repo: PipelineRepo, runId: number) => change(`/repos/${repo.repo}/actions/runs/${runId}/cancel`, "POST");
export const setEnabled = (repo: PipelineRepo, id: number, enabled: boolean) =>
  change(`/repos/${repo.repo}/actions/workflows/${id}/${enabled ? "enable" : "disable"}`, "PUT");

/** Puts the edited file on a new branch and opens a pull request; main is never written. */
export async function proposeWorkflow(repo: PipelineRepo, file: { path: string; text: string; sha?: string; title: string; author: string }): Promise<string> {
  const api = `/repos/${repo.repo}`;
  const head = await gh<{ object: { sha: string } }>(`${api}/git/ref/heads/${repo.branch}`);
  const branch = `panel/${file.path.split("/").pop()!.replace(/\.ya?ml$/, "")}-${Date.now().toString(36)}`;
  await gh(`${api}/git/refs`, { method: "POST", body: { ref: `refs/heads/${branch}`, sha: head.object.sha } });
  try {
    await gh(`${api}/contents/${file.path}`, {
      method: "PUT",
      body: { message: file.title, content: Buffer.from(file.text, "utf8").toString("base64"), branch, sha: file.sha },
    });
    const pr = await gh<{ html_url: string }>(`${api}/pulls`, {
      method: "POST",
      body: { title: file.title, head: branch, base: repo.branch, body: `Zmiana pipeline'u z panelu strony (/admin/pipelines), autor: ${file.author}.` },
    });
    return pr.html_url;
  } catch (error) {
    await gh(`${api}/git/refs/heads/${branch}`, { method: "DELETE" }).catch(() => undefined);
    throw error;
  }
}
