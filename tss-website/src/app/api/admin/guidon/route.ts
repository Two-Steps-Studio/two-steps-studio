import { NextResponse } from "next/server";
import type { AuthContext } from "@/lib/auth-helpers";
import { inScope, requireTeamScope } from "@/lib/team-access-server";
import { createServiceClient } from "@/lib/supabase-server";
import { logAdminAction } from "@/lib/admin-audit";
import { guidonProjectId, openTasksByColumn, taskFromGameReport } from "@/lib/guidon";
import { GuidonError, guidonBoardUrl, guidonColumns, guidonConfigured, guidonCreateTask, guidonSetStatus, guidonTasks } from "@/lib/guidon-server";

// /admin/tasks: each team's open Guidon tasks, adding one, moving one, and
// turning a game report into a task on the Games board. ADMIN and up see
// every team, a team lead only the teams they lead (and no game reports);
// the Guidon key stays on the server (guidon-server.ts).

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUS_RE = /^[a-z][a-z0-9_]{0,39}$/;

const actorOf = (auth: AuthContext) => auth.profile?.id || auth.user.id;
const fail = (e: unknown) => {
  if (e instanceof GuidonError) return NextResponse.json({ error: e.message }, { status: e.status >= 500 ? 502 : e.status });
  console.error("[admin/guidon]", e);
  return NextResponse.json({ error: "Guidon nie odpowiada" }, { status: 502 });
};

async function teamsWithBoards() {
  const { data } = await createServiceClient().from("teams").select("id, slug, name, guidon_url").order("sort");
  return (data ?? []).map((t) => ({ id: t.id as string, slug: t.slug as string, name: t.name as string, projectId: guidonProjectId(t.guidon_url) }));
}

export async function GET(request: Request) {
  const scope = await requireTeamScope();
  if (scope instanceof NextResponse) return scope;
  const teams = (await teamsWithBoards()).filter((t) => inScope(scope, t.id));
  if (!guidonConfigured()) return NextResponse.json({ configured: false, teams });
  const team = teams.find((t) => t.id === new URL(request.url).searchParams.get("team")) ?? teams.find((t) => t.projectId);
  if (!team?.projectId) return NextResponse.json({ configured: true, teams, team: team?.id ?? null, board: null });
  try {
    const [columns, tasks] = await Promise.all([guidonColumns(team.projectId), guidonTasks(team.projectId)]);
    return NextResponse.json({
      configured: true, teams, team: team.id,
      board: { url: guidonBoardUrl(team.projectId), columns, groups: openTasksByColumn(columns, tasks) },
    });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(request: Request) {
  const scope = await requireTeamScope();
  if (scope instanceof NextResponse) return scope;
  const { auth } = scope;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const teams = (await teamsWithBoards()).filter((t) => inScope(scope, t.id));
  const db = createServiceClient();

  try {
    // A game report becomes a task on the Games board, once.
    if (typeof body?.report_id === "string" && UUID_RE.test(body.report_id)) {
      if (!scope.isAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const games = teams.find((t) => t.slug === "games");
      if (!games?.projectId) return NextResponse.json({ error: "Dział Games nie ma tablicy w Guidonie (/admin/teams)" }, { status: 409 });
      const { data: report } = await db.from("game_reports").select("*").eq("id", body.report_id).maybeSingle();
      if (!report) return NextResponse.json({ error: "Nie ma takiego zgłoszenia" }, { status: 404 });
      if (report.guidon_task_id) return NextResponse.json({ error: "To zgłoszenie ma już zadanie" }, { status: 409 });
      const { data: project } = await db.from("projects").select("title_pl").eq("id", report.project_id).maybeSingle();
      const site = process.env.NEXT_PUBLIC_APP_URL ?? "https://twostepsstudio.gg";
      const { task } = await guidonCreateTask(games.projectId, {
        ...taskFromGameReport(report, project?.title_pl ?? "gra", `${site}/admin/reports`),
        status: "backlog",
      });
      // Without add-guidon-links.sql the task still exists; only the link back is missing.
      await db.from("game_reports").update({ guidon_task_id: task.id, status: report.status === "new" ? "confirmed" : report.status }).eq("id", report.id);
      await logAdminAction(db, { actorId: actorOf(auth), action: "guidon.task.from_report", target: report.id, detail: { task: task.id } });
      return NextResponse.json({ ok: true, url: guidonBoardUrl(games.projectId) });
    }

    const team = teams.find((t) => t.id === body?.team_id);
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const description = typeof body?.description === "string" ? body.description.trim().slice(0, 4000) : "";
    if (!team?.projectId || !title || title.length > 200) return NextResponse.json({ error: "Podaj tytuł (max 200 znaków) i dział z tablicą" }, { status: 400 });
    const { task } = await guidonCreateTask(team.projectId, { title, description: description || undefined, status: "todo" });
    await logAdminAction(db, { actorId: actorOf(auth), action: "guidon.task.create", target: team.slug, detail: { task: task.id, title } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

export async function PATCH(request: Request) {
  const scope = await requireTeamScope();
  if (scope instanceof NextResponse) return scope;
  const { auth } = scope;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const taskId = typeof body?.task_id === "string" ? body.task_id : "";
  const status = typeof body?.status === "string" ? body.status : "";
  if (!UUID_RE.test(taskId) || !STATUS_RE.test(status)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  try {
    // A lead moves only tasks on a board of a team they lead.
    if (!scope.isAdmin) {
      const team = (await teamsWithBoards()).find((t) => t.id === body?.team_id && inScope(scope, t.id));
      const onBoard = team?.projectId && (await guidonTasks(team.projectId)).some((t) => t.id === taskId);
      if (!onBoard) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    await guidonSetStatus(taskId, status);
    await logAdminAction(createServiceClient(), { actorId: actorOf(auth), action: "guidon.task.status", target: taskId, detail: { status } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
