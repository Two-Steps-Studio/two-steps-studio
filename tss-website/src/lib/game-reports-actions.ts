"use server";

import { createClient } from "@/lib/supabase-server";
import { getProfileId } from "@/lib/profile-id";
import { describeDbError } from "@/lib/db-error";
import { insertErrorResult, parseGameReport, type GameReportResult } from "@/lib/game-reports";

/**
 * Game page form -> game_reports, through the player's own session: RLS
 * checks the reporter, the game and the source, the trigger the hourly
 * limit. Bound to the project id by the form (useActionState).
 */
export async function submitGameReport(
  projectId: string,
  _prev: { result: GameReportResult | null },
  formData: FormData
): Promise<{ result: GameReportResult }> {
  const input = parseGameReport(Object.fromEntries(formData));
  if (!input) return { result: "invalid" };

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { result: "signedOut" };

  const { error } = await supabase.from("game_reports").insert({
    project_id: projectId,
    reporter_id: getProfileId(data.user),
    source: "web",
    ...input,
  });
  if (error) {
    console.error("[game-reports] insert:", describeDbError(error));
    return { result: insertErrorResult(error) };
  }
  return { result: "sent" };
}
