import { NextResponse } from "next/server";
import { requireAuth, requireRole, isAuthError, type AuthContext } from "@/lib/auth-helpers";
import { createServiceClient } from "@/lib/supabase-server";

// Access per team: a team lead (team_members.role = 'lead') who is not an
// admin gets the panels marked `lead` in ADMIN_PANELS, scoped to the teams
// they lead. Admins see every team.

export type TeamScope = { auth: AuthContext; isAdmin: boolean; teamIds: string[] | null }; // null = every team

export async function ledTeamIds(profileId: string | undefined): Promise<string[]> {
  if (!profileId) return [];
  const { data } = await createServiceClient().from("team_members").select("team_id").eq("profile_id", profileId).eq("role", "lead");
  return (data ?? []).map((r) => r.team_id as string);
}

/** ADMIN and up see every team; a team lead only theirs; anyone else gets 403. */
export async function requireTeamScope(): Promise<TeamScope | NextResponse> {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  if (!requireRole(auth, "ADMIN")) return { auth, isAdmin: true, teamIds: null };
  const teamIds = await ledTeamIds(auth.profile?.id);
  if (teamIds.length === 0) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return { auth, isAdmin: false, teamIds };
}

export const inScope = (scope: TeamScope, teamId: string | undefined) =>
  !!teamId && (scope.teamIds === null || scope.teamIds.includes(teamId));
