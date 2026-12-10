"use server";

import { revalidatePath } from "next/cache";
import { createClient, createServiceClient } from "@/lib/supabase-server";
import { getProfileId } from "@/lib/profile-id";
import { describeDbError } from "@/lib/db-error";
import { parseMeeting, type MeetingResult } from "@/lib/teams";
import { isTeamStaff } from "@/lib/teams-data";

// Meetings through the member's own session: RLS (add-team-hub.sql) checks
// membership and authorship, so a refused write comes back as zero rows.
// ADMIN/OWNER plan and cancel in any team through the service role, as on
// the reads in teams-data.ts.

export async function planMeeting(
  teamId: string,
  _prev: { result: MeetingResult | null },
  formData: FormData
): Promise<{ result: MeetingResult }> {
  const input = parseMeeting(Object.fromEntries(formData));
  if (!input) return { result: "invalid" };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { result: "signedOut" };

  const db = (await isTeamStaff()) ? createServiceClient() : supabase;
  const { error } = await db
    .from("team_meetings")
    .insert({ team_id: teamId, created_by: getProfileId(data.user), ...input });
  if (error) {
    console.error("[teams] plan meeting:", describeDbError(error));
    return { result: error.code === "42501" ? "denied" : "error" };
  }
  revalidatePath("/[lang]/team/[slug]", "page");
  return { result: "saved" };
}

export async function cancelMeeting(meetingId: string): Promise<{ ok: boolean }> {
  const db = (await isTeamStaff()) ? createServiceClient() : await createClient();
  const { data, error } = await db.from("team_meetings").delete().eq("id", meetingId).select("id");
  if (error) console.error("[teams] cancel meeting:", describeDbError(error));
  if (!data?.length) return { ok: false };
  revalidatePath("/[lang]/team/[slug]", "page");
  return { ok: true };
}
