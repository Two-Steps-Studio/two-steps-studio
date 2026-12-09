import { NextResponse } from "next/server";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth-helpers";
import { createServiceClient } from "@/lib/supabase-server";
import { describeDbError } from "@/lib/db-error";
import { GAME_REPORT_STATUSES, isMissingTable, type AdminGameReport, type GameReportStatus } from "@/lib/game-reports";

// Staff queue for game reports (add-game-reports.sql): MODERATOR and up,
// checked like /api/moderation; the service client reads every game's
// reports, which RLS only shows to their reporter and the project's team.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isStatus = (v: unknown): v is GameReportStatus =>
  typeof v === "string" && (GAME_REPORT_STATUSES as readonly string[]).includes(v);

async function staff() {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  return requireRole(auth, "MODERATOR");
}

export async function GET(request: Request) {
  const denied = await staff();
  if (denied) return denied;
  const params = new URL(request.url).searchParams;
  const project = params.get("project");
  const status = params.get("status");
  const db = createServiceClient();

  let query = db
    .from("game_reports")
    .select("id, project_id, reporter_id, discord_id, kind, body, version, platform, screenshot_url, source, status, created_at")
    .order("created_at", { ascending: false })
    .limit(300);
  if (project && UUID_RE.test(project)) query = query.eq("project_id", project);
  if (isStatus(status)) query = query.eq("status", status);

  const [reports, games] = await Promise.all([
    query,
    db.from("projects").select("id, title_pl").eq("island", "games").order("title_pl"),
  ]);
  if (reports.error) {
    if (isMissingTable(reports.error)) return NextResponse.json({ missing: true, reports: [], games: [] });
    console.error("[admin/game-reports]", describeDbError(reports.error));
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }

  const reporterIds = [...new Set(reports.data.map((r) => r.reporter_id).filter((x): x is string => !!x))];
  const { data: names } = reporterIds.length
    ? await db.from("profiles").select("id, username").in("id", reporterIds)
    : { data: [] as { id: string; username: string | null }[] };
  const nameOf = new Map((names ?? []).map((p) => [p.id, p.username]));

  const list: AdminGameReport[] = reports.data.map(({ reporter_id, ...r }) => ({
    ...r,
    reporter: reporter_id ? (nameOf.get(reporter_id) ?? reporter_id) : null,
  }));
  return NextResponse.json({ reports: list, games: games.data ?? [] });
}

export async function PATCH(request: Request) {
  const denied = await staff();
  if (denied) return denied;
  const body = (await request.json().catch(() => null)) as { id?: string; status?: string } | null;
  if (!body?.id || !UUID_RE.test(body.id) || !isStatus(body.status)) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const db = createServiceClient();
  const { data, error } = await db.from("game_reports").update({ status: body.status }).eq("id", body.id).select("id");
  if (error) {
    console.error("[admin/game-reports]", describeDbError(error));
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }
  if (!data?.length) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
