import { NextResponse } from "next/server";
import { requireAuth, requireRole, isAuthError, type AuthContext } from "@/lib/auth-helpers";
import { createServiceClient } from "@/lib/supabase-server";
import { describeDbError } from "@/lib/db-error";
import { logAdminAction, changedFields } from "@/lib/admin-audit";
import { isMissingTable } from "@/lib/game-reports";
import { parseTeamLinks, type AdminTeam, type TeamRole } from "@/lib/teams";
import { queueMemberSync } from "@/lib/members-server";

// /admin/teams (add-team-hub.sql): who is in which department or company,
// and each team's Discord and Guidon links. ADMIN and up; the browser has no
// write grants on teams or team_members, so this service-role route is the
// only writer. Every change goes to admin_audit_log.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PERSON_RE = /^[A-Za-z0-9_-]{1,64}$/;
const isRole = (v: unknown): v is TeamRole => v === "lead" || v === "member";

async function admin(): Promise<AuthContext | NextResponse> {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  return requireRole(auth, "ADMIN") ?? auth;
}
const actorOf = (auth: AuthContext) => auth.profile?.id || auth.user.id;
const dbError = (error: unknown) => {
  console.error("[admin/teams]", describeDbError(error));
  return NextResponse.json({ error: "Database error" }, { status: 500 });
};

export async function GET() {
  const auth = await admin();
  if (isAuthError(auth)) return auth;
  const db = createServiceClient();
  const [teams, members] = await Promise.all([
    db.from("teams").select("id, slug, kind, name, description, island, discord_url, guidon_url").order("sort"),
    db.from("team_members").select("team_id, profile_id, role"),
  ]);
  if (teams.error) {
    if (isMissingTable(teams.error)) return NextResponse.json({ missing: true, teams: [] });
    return dbError(teams.error);
  }
  if (members.error) return dbError(members.error);
  const ids = [...new Set(members.data.map((m) => m.profile_id as string))];
  const { data: people } = ids.length
    ? await db.from("profiles").select("id, username, handle").in("id", ids)
    : { data: [] as { id: string; username: string | null; handle: string | null }[] };
  const personOf = new Map((people ?? []).map((p) => [p.id, p]));
  const list: AdminTeam[] = teams.data.map((t) => ({
    ...t,
    members: members.data
      .filter((m) => m.team_id === t.id)
      .map((m) => ({ profile_id: m.profile_id, role: m.role, username: personOf.get(m.profile_id)?.username ?? null, handle: personOf.get(m.profile_id)?.handle ?? null })),
  })) as AdminTeam[];
  return NextResponse.json({ teams: list });
}

/** Add a person (by @handle or profile id) to a team, or change their role. */
export async function POST(request: Request) {
  const auth = await admin();
  if (isAuthError(auth)) return auth;
  const body = (await request.json().catch(() => null)) as { teamId?: string; person?: string; role?: string } | null;
  const person = body?.person?.trim().replace(/^@/, "") ?? "";
  // A handle (a-z 0-9 _), a Discord snowflake or a UUID: safe inside the filter below.
  if (!body?.teamId || !UUID_RE.test(body.teamId) || !PERSON_RE.test(person) || !isRole(body.role)) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const db = createServiceClient();
  const { data: profile, error } = await db
    .from("profiles").select("id, username")
    .or(`handle.eq.${person.toLowerCase()},id.eq.${person}`)
    .maybeSingle();
  if (error) return dbError(error);
  if (!profile) return NextResponse.json({ error: "Nie ma takiej osoby" }, { status: 404 });

  const row = { team_id: body.teamId, profile_id: profile.id, role: body.role };
  const { error: upsertError } = await db.from("team_members").upsert(row, { onConflict: "team_id,profile_id" });
  if (upsertError) return dbError(upsertError);
  await queueMemberSync(db, [profile.id], actorOf(auth));
  await logAdminAction(db, { actorId: actorOf(auth), action: "team.member.set", target: body.teamId, detail: { profile: profile.id, role: body.role } });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const auth = await admin();
  if (isAuthError(auth)) return auth;
  const params = new URL(request.url).searchParams;
  const teamId = params.get("team") ?? "";
  const profileId = params.get("profile") ?? "";
  if (!UUID_RE.test(teamId) || !profileId) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const db = createServiceClient();
  const { data, error } = await db.from("team_members").delete().eq("team_id", teamId).eq("profile_id", profileId).select("profile_id");
  if (error) return dbError(error);
  if (!data?.length) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await queueMemberSync(db, [profileId], actorOf(auth));
  await logAdminAction(db, { actorId: actorOf(auth), action: "team.member.remove", target: teamId, detail: { profile: profileId } });
  return NextResponse.json({ ok: true });
}

/** A team's description and its Discord / Guidon links. */
export async function PATCH(request: Request) {
  const auth = await admin();
  if (isAuthError(auth)) return auth;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const teamId = typeof body?.teamId === "string" ? body.teamId : "";
  const links = body ? parseTeamLinks(body) : null;
  if (!UUID_RE.test(teamId) || !links) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const db = createServiceClient();
  const { data: before } = await db.from("teams").select("description, discord_url, guidon_url").eq("id", teamId).maybeSingle();
  if (!before) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const { error } = await db.from("teams").update(links).eq("id", teamId);
  if (error) return dbError(error);
  await logAdminAction(db, { actorId: actorOf(auth), action: "team.update", target: teamId, detail: changedFields(before, links) });
  return NextResponse.json({ ok: true });
}
