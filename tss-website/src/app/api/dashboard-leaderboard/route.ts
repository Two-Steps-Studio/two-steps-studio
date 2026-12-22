import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase-server";
import { serverError } from "@/lib/api-response";
import { sharedCache } from "@/lib/shared-cache";

export const dynamic = "force-dynamic";

// Public, read-only leaderboard for the TV dashboard (/dashboard) - no
// login wall there, so this uses the service client rather than relying on
// anon-key RLS on `profiles` being permissive (verified elsewhere this
// session that RLS on similar tables can silently return nothing for
// anon). Only non-sensitive, already-public fields are selected.
async function loadLeaderboard() {
  const supabase = createServiceClient();
  const [byLevel, byMoney] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, username, avatar_url, level, xp")
      .order("level", { ascending: false })
      .order("xp", { ascending: false })
      .limit(5),
    supabase
      .from("profiles")
      .select("id, username, avatar_url, money")
      .order("money", { ascending: false })
      .limit(5),
  ]);
  const error = byLevel.error || byMoney.error;
  if (error) throw error;

  // Per-user "online now" badge, synced by the bot into discord_presence
  // every 60s (see tss-dc-bot/index.js updateDiscordStats) - matches the
  // same online/dnd-counts-as-online definition used for the aggregate
  // discord_stats.online_users count, so the leaderboard dots agree with
  // the top-level "Online" tile instead of using a different rule.
  const userIds = [...new Set([...(byLevel.data ?? []), ...(byMoney.data ?? [])].map((u) => u.id))];
  let onlineIds = new Set<string>();
  if (userIds.length > 0) {
    const { data: presence, error: presenceError } = await supabase
      .from("discord_presence")
      .select("user_id, status")
      .in("user_id", userIds);
    if (presenceError) console.error("[dashboard-leaderboard] presence error:", presenceError.message);
    onlineIds = new Set(
      (presence ?? []).filter((p) => p.status === "online" || p.status === "dnd").map((p) => p.user_id)
    );
  }
  const withOnline = <T extends { id: string }>(rows: T[] | null) =>
    (rows ?? []).map((u) => ({ ...u, online: onlineIds.has(u.id) }));

  return { byLevel: withOnline(byLevel.data), byMoney: withOnline(byMoney.data) };
}

// Polled every minute by each open dashboard (a TV shows it all day).
export async function GET() {
  try {
    return NextResponse.json(await sharedCache("api:dashboard-leaderboard", 60_000, loadLeaderboard));
  } catch (error) {
    return serverError("[dashboard-leaderboard]", error);
  }
}
