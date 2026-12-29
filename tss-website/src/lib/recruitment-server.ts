import { connection } from "next/server";
import { describeDbError } from "@/lib/db-error";
import { ROLE_COLUMNS, isMissingRecruitmentSql, type Area, type RecruitmentRole } from "@/lib/recruitment";
import { sharedCache } from "@/lib/shared-cache";
import { createPublicClient, createServiceClient } from "@/lib/supabase-server";
import type { TeamScope } from "@/lib/team-access-server";

/** Open roles for /recruitment, newest first. The same for everyone, kept for a minute. */
export async function listOpenRoles(): Promise<RecruitmentRole[]> {
  await connection();
  try {
    return await sharedCache("recruitment:open-roles", 60_000, async () => {
      const { data, error } = await createPublicClient()
        .from("recruitment_roles").select(ROLE_COLUMNS).eq("open", true).order("created_at", { ascending: false }).limit(50);
      // Before add-recruitment-roles.sql the page is just the open application.
      if (isMissingRecruitmentSql(error)) return [];
      if (error) throw error;
      return data as RecruitmentRole[];
    });
  } catch (error) {
    console.error("[recruitment] open roles failed:", describeDbError(error));
    throw error;
  }
}

/** The departments whose applicants this person may see: null = all (staff), a lead only their own. */
export async function areasInScope(scope: TeamScope): Promise<Area[] | null> {
  if (scope.teamIds === null) return null;
  const { data, error } = await createServiceClient().from("teams").select("island").in("id", scope.teamIds);
  if (error) throw error;
  return (data ?? []).map((t) => t.island as Area | null).filter((a): a is Area => a !== null);
}
