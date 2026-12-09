import { createClient } from "@/lib/supabase-server";
import { getViewerId } from "@/lib/community-data";
import { describeDbError } from "@/lib/db-error";
import { TEAM_COLUMNS, type Team, type TeamMeeting, type TeamMember, type TeamRole } from "@/lib/teams";

// Reads go through the visitor's own session: RLS (add-team-hub.sql) shows
// a team, its people and meetings to its members only, so a team that does
// not come back is "not yours" and the page answers 404. Errors are logged
// and read as "nothing there", like projects-data.ts.

export type MyTeam = Team & { role: TeamRole };

export async function listMyTeams(): Promise<MyTeam[]> {
  const viewerId = await getViewerId();
  if (!viewerId) return [];
  const supabase = await createClient();
  try {
    const [teams, roles] = await Promise.all([
      supabase.from("teams").select(TEAM_COLUMNS).order("sort"),
      supabase.from("team_members").select("team_id, role").eq("profile_id", viewerId),
    ]);
    if (teams.error) throw teams.error;
    if (roles.error) throw roles.error;
    const roleOf = new Map((roles.data ?? []).map((r) => [r.team_id as string, r.role as TeamRole]));
    return ((teams.data ?? []) as Team[]).flatMap((t) => {
      const role = roleOf.get(t.id);
      return role ? [{ ...t, role }] : [];
    });
  } catch (error) {
    console.error("[teams] list failed:", describeDbError(error));
    return [];
  }
}

export type TeamSpace = {
  team: Team;
  role: TeamRole;
  viewerId: string;
  members: TeamMember[];
  meetings: TeamMeeting[];
};

/** One team with its people and the meetings of the last 30 days onwards. */
export async function getTeamSpace(slug: string): Promise<TeamSpace | null> {
  const viewerId = await getViewerId();
  if (!viewerId) return null;
  const supabase = await createClient();
  try {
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
    const role = rows.find((m) => m.profile_id === viewerId)?.role;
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
    return { team: team as Team, role, viewerId, members: list, meetings: (meetings.data ?? []) as TeamMeeting[] };
  } catch (error) {
    console.error("[teams] space failed:", describeDbError(error));
    return null;
  }
}
