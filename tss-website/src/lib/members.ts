// /admin/members: the people of the studio, their teams and site roles,
// kept in step with Discord roles through role_mappings (add-member-sync.sql).
// No server imports: the page and the routes share these types and rules.
import type { TeamRole } from "@/lib/teams";

export type ManagedRole = "ADMIN" | "MODERATOR";
export const MANAGED_ROLES: readonly ManagedRole[] = ["ADMIN", "MODERATOR"];

export interface MemberTeam {
  team_id: string;
  role: TeamRole;
}

export interface StudioMember {
  id: string; // Discord id = profiles.id
  username: string | null;
  handle: string | null;
  avatar_url: string | null;
  level: number;
  teams: MemberTeam[];
  /** ADMIN / MODERATOR given to this person directly (user_roles.user_id). */
  roles: ManagedRole[];
  discord_roles: string[];
  warnings: number;
  /** Mapped Discord roles that disagree with the site (names), both ways. */
  mismatch: { missing: string[]; extra: string[] };
}

export interface RoleMapping {
  discord_role_id: string;
  team_id: string | null;
  team_role: TeamRole | null;
  global_role: ManagedRole | null;
}

export const MAX_BULK = 50;
const SNOWFLAKE = /^\d{15,20}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isTeamRole = (v: unknown): v is TeamRole => v === "lead" || v === "member";
const isManagedRole = (v: unknown): v is ManagedRole => v === "ADMIN" || v === "MODERATOR";

/** One change in /admin/members, applied to every selected person. */
export type MemberChange =
  | { action: "team_set"; team_id: string; role: TeamRole }
  | { action: "team_remove"; team_id: string }
  | { action: "role_set"; role: ManagedRole; on: boolean }
  /** "Przyjmij do studia": join a team and get a welcome message from the bot. */
  | { action: "admit"; team_id: string; role: TeamRole }
  /** "Odejście ze studia": out of every team and site role. Account and level stay. */
  | { action: "leave" };

export type ParsedMemberChange = { userIds: string[]; change: MemberChange } | { error: string };

export function parseMemberChange(body: unknown): ParsedMemberChange {
  const b = (body ?? {}) as Record<string, unknown>;
  const ids = Array.isArray(b.user_ids) ? [...new Set(b.user_ids.map(String))] : [];
  if (!ids.length || ids.length > MAX_BULK || !ids.every((id) => SNOWFLAKE.test(id))) {
    return { error: `Wybierz od 1 do ${MAX_BULK} osób` };
  }
  const teamId = typeof b.team_id === "string" ? b.team_id : "";
  switch (b.action) {
    case "team_set":
    case "admit":
      if (!UUID_RE.test(teamId) || !isTeamRole(b.role)) return { error: "Wybierz dział i funkcję" };
      return { userIds: ids, change: { action: b.action, team_id: teamId, role: b.role } };
    case "team_remove":
      if (!UUID_RE.test(teamId)) return { error: "Wybierz dział" };
      return { userIds: ids, change: { action: "team_remove", team_id: teamId } };
    case "role_set":
      if (!isManagedRole(b.role) || typeof b.on !== "boolean") return { error: "Wybierz rolę" };
      return { userIds: ids, change: { action: "role_set", role: b.role, on: b.on } };
    case "leave":
      return { userIds: ids, change: { action: "leave" } };
    default:
      return { error: "Nieznana akcja" };
  }
}

/**
 * Who may make this change, given the actor's roles: ADMIN covers teams and
 * MODERATOR; giving or taking ADMIN, and sending an ADMIN or OWNER out of
 * the studio, is the OWNER's. Nobody changes their own site roles.
 */
export function memberChangeRefusal(
  change: MemberChange,
  actor: { id: string; isOwner: boolean },
  targets: { id: string; isAdmin: boolean }[],
): string | null {
  const touchesRoles = change.action === "role_set" || change.action === "leave";
  if (touchesRoles && targets.some((t) => t.id === actor.id)) return "Nie zmieniasz własnych uprawnień";
  if (change.action === "role_set" && change.role === "ADMIN" && !actor.isOwner) return "Rolę Admin nadaje i odbiera tylko Owner";
  if (change.action === "leave" && !actor.isOwner && targets.some((t) => t.isAdmin)) return "Admina może wypisać ze studia tylko Owner";
  return null;
}

/**
 * Mapped Discord roles that disagree with the site: `missing` should be on
 * Discord and isn't, `extra` is on Discord and the site says it shouldn't.
 * Uses the role names the bot last saw (profiles.discord_roles).
 */
export function roleMismatch(
  member: { teams: MemberTeam[]; roles: ManagedRole[]; discord_roles: string[] },
  mappings: RoleMapping[],
  roleNames: Map<string, string>,
): { missing: string[]; extra: string[] } {
  const has = new Set(member.discord_roles);
  const missing: string[] = [];
  const extra: string[] = [];
  for (const m of mappings) {
    const name = roleNames.get(m.discord_role_id);
    if (!name) continue;
    const want = m.global_role
      ? member.roles.includes(m.global_role)
      : member.teams.some((t) => t.team_id === m.team_id && (m.team_role === "member" || t.role === "lead"));
    if (want && !has.has(name)) missing.push(name);
    if (!want && has.has(name)) extra.push(name);
  }
  return { missing, extra };
}

export type ParsedMapping = RoleMapping | { error: string };

export function parseRoleMapping(body: unknown): ParsedMapping {
  const b = (body ?? {}) as Record<string, unknown>;
  const roleId = typeof b.discord_role_id === "string" ? b.discord_role_id : "";
  if (!SNOWFLAKE.test(roleId)) return { error: "Wybierz rolę z Discorda" };
  if (isManagedRole(b.global_role)) {
    return { discord_role_id: roleId, team_id: null, team_role: null, global_role: b.global_role };
  }
  if (typeof b.team_id === "string" && UUID_RE.test(b.team_id) && isTeamRole(b.team_role)) {
    return { discord_role_id: roleId, team_id: b.team_id, team_role: b.team_role, global_role: null };
  }
  return { error: "Wybierz dział i funkcję albo rolę strony" };
}
