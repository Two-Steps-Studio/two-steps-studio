import { createClient, createServiceClient } from "@/lib/supabase-server";
import { getViewerId } from "@/lib/community-data";
import { describeDbError } from "@/lib/db-error";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth-helpers";
import { TEAM_COLUMNS, type Team, type TeamAccess, type TeamMeeting, type TeamMember, type TeamRole } from "@/lib/teams";

// Reads go through the visitor's own session: RLS (add-team-hub.sql) shows
// a team, its people and meetings to its members only, so a team that does
// not come back is "not yours" and the page answers 404. Errors are logged
// and thrown: an outage is the error page, not "you are in no team".
// ADMIN and OWNER see every team without being in it (kenic 2026-12-10):
// their reads go through the service role, since RLS shows members only.

/** Whether the signed-in account is ADMIN or OWNER (auth-helpers roles). */
export async function isTeamStaff(): Promise<boolean> {
  const auth = await requireAuth();
  return !isAuthError(auth) && requireRole(auth, "ADMIN") === null;
}

/** The staff's service client, or the visitor's own RLS-scoped one. */
async function teamClient(staff: boolean) {
  return staff ? createServiceClient() : await createClient();
}

export type MyTeam = Team & { role: TeamAccess; nextMeeting: Pick<TeamMeeting, "title" | "starts_at"> | null };

export async function listMyTeams(): Promise<MyTeam[]> {
  const viewerId = await getViewerId();
  if (!viewerId) return [];
  try {
    const staff = await isTeamStaff();
    const supabase = await teamClient(staff);
    const [teams, roles] = await Promise.all([
      supabase.from("teams").select(TEAM_COLUMNS).order("sort"),
      supabase.from("team_members").select("team_id, role").eq("profile_id", viewerId),
    ]);
    if (teams.error) throw teams.error;
    if (roles.error) throw roles.error;
    const roleOf = new Map((roles.data ?? []).map((r) => [r.team_id as string, r.role as TeamRole]));
    const mine = ((teams.data ?? []) as Team[]).flatMap((t) => {
      const role: TeamAccess | undefined = roleOf.get(t.id) ?? (staff ? "staff" : undefined);
      return role ? [{ ...t, role }] : [];
    });
    // The next meeting of each team, in one read (a meeting still running counts for its first hour).
    const { data: soon } = mine.length
      ? await supabase.from("team_meetings").select("team_id, title, starts_at")
        .in("team_id", mine.map((t) => t.id)).gte("starts_at", new Date(Date.now() - 3600_000).toISOString())
        .order("starts_at").limit(50)
      : { data: [] };
    const next = new Map<string, MyTeam["nextMeeting"]>();
    for (const m of (soon ?? []) as { team_id: string; title: string; starts_at: string }[]) {
      if (!next.has(m.team_id)) next.set(m.team_id, { title: m.title, starts_at: m.starts_at });
    }
    return mine.map((t) => ({ ...t, nextMeeting: next.get(t.id) ?? null }));
  } catch (error) {
    console.error("[teams] list failed:", describeDbError(error));
    throw error;
  }
}

export type TeamSpace = {
  team: Team;
  role: TeamAccess;
  /** ADMIN/OWNER: manages every meeting, member or not. */
  staff: boolean;
  viewerId: string;
  members: TeamMember[];
  meetings: TeamMeeting[];
};

/** One team with its people and the meetings of the last 30 days onwards. */
export async function getTeamSpace(slug: string): Promise<TeamSpace | null> {
  const viewerId = await getViewerId();
  if (!viewerId) return null;
  try {
    const staff = await isTeamStaff();
    const supabase = await teamClient(staff);
    const { data: team, error } = await supabase.from("teams").select(TEAM_COLUMNS).eq("slug", slug).maybeSingle();
    if (error) throw error;
    if (!team) return null;
    const since = new Date(Date.now() - 30 * 24 * 3600_000).toISOString();
    const [members, meetings] = await Promise.all([
      supabase.from("team_members").select("profile_id, role").eq("team_id", team.id),
      supabase.from("team_meetings").select("id, title, agenda, starts_at, duration_min, created_by")
        .eq("team_id", team.id).gte("starts_at", since).order("starts_at").limit(100),
    ]);
    if (members.error) throw members.error;
    if (meetings.error) throw meetings.error;
    const rows = (members.data ?? []) as { profile_id: string; role: TeamRole }[];
    const role: TeamAccess | undefined = rows.find((m) => m.profile_id === viewerId)?.role ?? (staff ? "staff" : undefined);
    if (!role) return null;
    const { data: people } = await supabase
      .from("public_profiles")
      .select("id, handle, username, avatar_url")
      .in("id", rows.map((m) => m.profile_id));
    const personOf = new Map((people ?? []).map((p) => [p.id as string, p]));
    const list: TeamMember[] = rows
      .map((m) => {
        const p = personOf.get(m.profile_id);
        return { ...m, username: p?.username ?? null, handle: p?.handle ?? null, avatar_url: p?.avatar_url ?? null };
      })
      .sort((a, b) => (a.role === b.role ? (a.username ?? "").localeCompare(b.username ?? "") : a.role === "lead" ? -1 : 1));
    return { team: team as Team, role, staff, viewerId, members: list, meetings: (meetings.data ?? []) as TeamMeeting[] };
  } catch (error) {
    console.error("[teams] space failed:", describeDbError(error));
    throw error;
  }
}
