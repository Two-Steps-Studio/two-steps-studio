import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase-server";
import { serverError } from "@/lib/api-response";
import { sharedCache } from "@/lib/shared-cache";

export const dynamic = "force-dynamic";

// Public, read-only recent-activity feed for /dashboard (joins, level-ups,
// purchases - see tss-dc-bot/db/activity_log_schema.sql). Service client
// since activity_log has RLS with no anon policy, same as every other new
// table this session (deny-by-default, verified live more than once that
// the anon-key client silently returns nothing rather than erroring).
async function loadActivity() {
  const { data, error } = await createServiceClient()
    .from("activity_log")
    .select("type, username, detail, created_at")
    .order("created_at", { ascending: false })
    .limit(15);
  if (error) throw error;
  return { events: data ?? [] };
}

// Polled every minute by each open dashboard (a TV shows it all day).
export async function GET() {
  try {
    return NextResponse.json(await sharedCache("api:dashboard-activity", 60_000, loadActivity));
  } catch (error) {
    return serverError("[dashboard-activity]", error);
  }
}
