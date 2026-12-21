import type { SupabaseClient } from "@supabase/supabase-js";
import type { MemberChange, ManagedRole, RoleMapping, StudioMember } from "@/lib/members";
import { MANAGED_ROLES, roleMismatch } from "@/lib/members";
import type { TeamRole } from "@/lib/teams";

// Server side of /admin/members (service role, after the route's admin
// check). Writes go to team_members / user_roles, then one bot_commands row
// tells the bot to bring those people's mapped Discord roles in line.

const isManaged = (r: string): r is ManagedRole => (MANAGED_ROLES as readonly string[]).includes(r);
// Missing table (migration not run yet) or a CHECK that does not know the
// command yet: both mean "paste rebuild-all.sql", not a server error.
const notReady = (code?: string) => code === "PGRST205" || code === "42P01" || code === "23514";

/** Queue a Discord role sync; false when the bot queue is not ready yet. */
export async function queueMemberSync(
  db: SupabaseClient,
  userIds: string[],
  requestedBy: string,
  welcomeTeam?: string,
): Promise<boolean> {
  if (!userIds.length) return true;
  const payload: Record<string, unknown> = { user_ids: userIds };
  if (welcomeTeam) payload.welcome_team = welcomeTeam;
  const { error } = await db.from("bot_commands").insert({ type: "member_sync", payload, requested_by: requestedBy });
  if (error && !notReady(error.code)) throw error;
  return !error;
}

/** People with an ADMIN or OWNER grant, or settings.isAdmin - the ones only the Owner may send away. */
export async function adminIds(db: SupabaseClient, ids: string[]): Promise<Set<string>> {
  const [grants, profiles] = await Promise.all([
    db.from("user_roles").select("user_id").in("user_id", ids).in("role", ["ADMIN", "OWNER"]),
    db.from("profiles").select("id, settings").in("id", ids),
  ]);
  const out = new Set((grants.data ?? []).map((g) => g.user_id as string));
  for (const p of profiles.data ?? []) if ((p.settings as { isAdmin?: boolean } | null)?.isAdmin === true) out.add(p.id);
  return out;
}

export async function applyMemberChange(db: SupabaseClient, change: MemberChange, ids: string[]) {
  const check = ({ error }: { error: unknown }) => { if (error) throw error; };
  switch (change.action) {
    case "team_set":
    case "admit":
      check(await db.from("team_members").upsert(
        ids.map((profile_id) => ({ team_id: change.team_id, profile_id, role: change.role })),
        { onConflict: "team_id,profile_id" },
      ));
      return;
    case "team_remove":
      check(await db.from("team_members").delete().eq("team_id", change.team_id).in("profile_id", ids));
      return;
    case "role_set": {
      if (!change.on) {
        check(await db.from("user_roles").delete().eq("role", change.role).in("user_id", ids));
        return;
      }
      const { data, error } = await db.from("user_roles").select("user_id").eq("role", change.role).in("user_id", ids);
      if (error) throw error;
      const have = new Set((data ?? []).map((r) => r.user_id as string));
      const rows = ids.filter((id) => !have.has(id)).map((user_id) => ({ role: change.role, user_id }));
      if (rows.length) check(await db.from("user_roles").insert(rows));
      return;
    }
    case "leave":
      check(await db.from("team_members").delete().in("profile_id", ids));
      check(await db.from("user_roles").delete().in("user_id", ids).in("role", [...MANAGED_ROLES]));
      return;
  }
}

type ProfileRow = { id: string; username: string | null; handle: string | null; avatar_url: string | null; level: number | null; discord_roles: string[] | null };

/** The studio (everyone in a team or with a site role), or a search over all profiles. */
export async function listMembers(db: SupabaseClient, search: string) {
  const [teams, mappings, guildRoles] = await Promise.all([
    db.from("teams").select("id, slug, name, kind").order("sort"),
    db.from("role_mappings").select("discord_role_id, team_id, team_role, global_role"),
    db.from("guild_roles").select("id, name").order("position", { ascending: false }),
  ]);
  if (teams.error) throw teams.error;

  let ids: string[];
  if (search) {
    // Characters that mean something in a PostgREST filter are dropped.
    const q = search.replace(/[%_,()"\\*:]/g, "");
    const { data, error } = await db.from("profiles").select("id")
      .or(`username.ilike.%${q}%,handle.ilike.%${q}%${/^\d{15,20}$/.test(q) ? `,id.eq.${q}` : ""}`)
      .limit(30);
    if (error) throw error;
    ids = (data ?? []).map((p) => p.id);
  } else {
    const [tm, ur] = await Promise.all([
      db.from("team_members").select("profile_id"),
      db.from("user_roles").select("user_id").not("user_id", "is", null),
    ]);
    if (tm.error) throw tm.error;
    ids = [...new Set([...(tm.data ?? []).map((r) => r.profile_id as string), ...(ur.data ?? []).map((r) => r.user_id as string)])];
  }

  const empty = { data: [] as never[], error: null };
  const [profiles, tm, ur, warns] = ids.length
    ? await Promise.all([
        db.from("profiles").select("id, username, handle, avatar_url, level, discord_roles").in("id", ids),
        db.from("team_members").select("team_id, profile_id, role").in("profile_id", ids),
        db.from("user_roles").select("user_id, role").in("user_id", ids),
        db.from("mod_warnings").select("user_id").in("user_id", ids),
      ])
    : [empty, empty, empty, empty];
  if (profiles.error) throw profiles.error;

  const maps = (mappings.error ? [] : mappings.data ?? []) as RoleMapping[];
  const roleNames = new Map((guildRoles.data ?? []).map((r) => [r.id as string, r.name as string]));
  const warnCount = new Map<string, number>();
  for (const w of warns.error ? [] : warns.data ?? []) warnCount.set(w.user_id, (warnCount.get(w.user_id) ?? 0) + 1);

  const members: StudioMember[] = ((profiles.data ?? []) as ProfileRow[]).map((p) => {
    const teamsOf = (tm.data ?? []).filter((r) => r.profile_id === p.id).map((r) => ({ team_id: r.team_id as string, role: r.role as TeamRole }));
    const rolesOf = (ur.data ?? []).filter((r) => r.user_id === p.id).map((r) => r.role as string).filter(isManaged);
    const discordRoles = Array.isArray(p.discord_roles) ? p.discord_roles : [];
    const base = { teams: teamsOf, roles: rolesOf, discord_roles: discordRoles };
    return {
      id: p.id,
      username: p.username,
      handle: p.handle,
      avatar_url: p.avatar_url,
      level: p.level ?? 0,
      ...base,
      warnings: warnCount.get(p.id) ?? 0,
      mismatch: roleMismatch(base, maps, roleNames),
    };
  });
  members.sort((a, b) => (a.username ?? "").localeCompare(b.username ?? "", "pl"));

  return {
    members,
    teams: teams.data ?? [],
    mappings: maps,
    guildRoles: (guildRoles.data ?? []) as { id: string; name: string }[],
    mappingsMissing: !!mappings.error,
  };
}
