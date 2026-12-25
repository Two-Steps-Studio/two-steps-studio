import { NextResponse } from "next/server";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth-helpers";
import { createServiceClient } from "@/lib/supabase-server";
import { logAdminAction } from "@/lib/admin-audit";
import { GithubError } from "@/lib/github-api";
import { reviewWorkflow, WORKFLOW_PATH } from "@/lib/pipelines";
import {
  cancelRun, failedJobs, findRepo, getPipelines, getSiteVersion, pipelinesToken, proposeWorkflow, readWorkflow, rerunFailed, runPipeline, setEnabled,
} from "@/lib/pipelines-server";

// The studio's GitHub Actions from the panel (/admin/pipelines). Admins
// look; starting, stopping and changing them is the Owner's.

const MAX_FILE = 200_000;
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const isPath = (value: unknown): value is string => typeof value === "string" && WORKFLOW_PATH.test(value);

function githubProblem(error: unknown) {
  console.error("[admin/pipelines]", error);
  const status = error instanceof GithubError ? error.status : 0;
  if (status === 409) return bad("Ktoś zmienił ten plik w międzyczasie. Otwórz go jeszcze raz.", 409);
  if (status === 403 || status === 404) return bad("GitHub odmówił. Sprawdź uprawnienia tokenu (Actions, Contents, Pull requests i Workflows: zapis).", 502);
  if (status === 422) return bad("GitHub nie przyjął tej zmiany.", 502);
  return bad("GitHub nie odpowiada. Spróbuj za chwilę.", 502);
}

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  const denied = requireRole(auth, "ADMIN");
  if (denied) return denied;
  const canChange = auth.roles.includes("OWNER");
  if (!pipelinesToken()) return NextResponse.json({ configured: false, canChange, repos: [] });

  const query = new URL(request.url).searchParams;
  try {
    if (!query.has("repo")) {
      const [repos, site] = await Promise.all([getPipelines(), getSiteVersion()]);
      return NextResponse.json({ configured: true, canChange, repos, site });
    }
    const repo = await findRepo(query.get("repo"));
    if (!repo) return bad("Nie ma takiego repo", 404);
    const run = Number(query.get("run"));
    if (Number.isSafeInteger(run) && run > 0) return NextResponse.json({ jobs: await failedJobs(repo, run) });
    const path = query.get("path");
    if (isPath(path)) return NextResponse.json(await readWorkflow(repo, path));
    return bad("Bad request");
  } catch (error) {
    return githubProblem(error);
  }
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  const denied = requireRole(auth, "OWNER");
  if (denied) return denied;
  if (!pipelinesToken()) return bad("Brak tokenu", 503);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return bad("Bad request");
  const actorId = auth.profile?.id || auth.user.id;

  try {
    const repo = await findRepo(body.repo);
    if (!repo) return bad("Nie ma takiego repo", 404);
    const audit = (action: string, target: string) =>
      logAdminAction(createServiceClient(), { actorId, action: `pipeline.${action}`, target: `${repo.repo}: ${target}` });

    if (body.action === "propose") {
      const { path, text, sha, title } = body;
      if (!isPath(path) || typeof text !== "string" || !text.trim() || text.length > MAX_FILE) return bad("Bad request");
      if (sha !== undefined && typeof sha !== "string") return bad("Bad request");
      const problem = reviewWorkflow(text).find((f) => f.level === "problem");
      if (problem) return bad(problem.text, 422);
      const url = await proposeWorkflow(repo, {
        path, text, sha, author: auth.profile?.username || "Owner",
        title: typeof title === "string" && title.trim() ? title.trim().slice(0, 120) : `Update ${path.split("/").pop()}`,
      });
      await audit("propose", url);
      return NextResponse.json({ ok: true, url });
    }

    const pipeline = repo.pipelines.find((p) => p.id === body.pipeline);
    if (!pipeline) return bad("Nie ma takiego pipeline'u", 404);
    const run = pipeline.runs.find((r) => r.id === body.run);
    if (body.action === "run") await runPipeline(repo, pipeline.id);
    else if (body.action === "enable" || body.action === "disable") await setEnabled(repo, pipeline.id, body.action === "enable");
    else if (body.action === "rerun" && run) await rerunFailed(repo, run.id);
    else if (body.action === "cancel" && run) await cancelRun(repo, run.id);
    else return bad("Bad request");
    await audit(body.action, pipeline.name);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return githubProblem(error);
  }
}
