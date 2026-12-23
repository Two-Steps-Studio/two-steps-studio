import { NextResponse } from "next/server";
import { requireAuth, requireAdmin, isAuthError } from "@/lib/auth-helpers";
import { createServiceClient } from "@/lib/supabase-server";
import { botHealth, type AdminOverview } from "@/lib/admin-panels";
import { getStudioOverview } from "@/lib/studio-status-server";
import { getSetupItems } from "@/lib/setup-check-server";
import { getQueueCounts } from "@/lib/admin-queues-server";

// Counts for the /admin home. A table that does not exist yet (its migration
// not run) counts as 0 instead of failing the whole page.
export async function GET() {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  const denied = requireAdmin(auth);
  if (denied) return denied;

  const db = createServiceClient();
  const count = async (q: PromiseLike<{ count: number | null; error: unknown }>) => {
    const { count: n, error } = await q;
    return error ? 0 : n ?? 0;
  };
  const head = { count: "exact" as const, head: true };
  const dayAgo = new Date(Date.now() - 24 * 3600_000).toISOString();

  const [queues, botCommandsFailed, stats, studio, setup] = await Promise.all([
    getQueueCounts(),
    count(db.from("bot_commands").select("id", head).eq("status", "failed").gte("created_at", dayAgo)),
    db.from("discord_stats").select("recorded_at, member_count, online_users")
      .order("recorded_at", { ascending: false }).limit(1).maybeSingle(),
    getStudioOverview(db),
    getSetupItems(db),
  ]);

  const row = stats.error ? null : stats.data;
  const body: AdminOverview = {
    studio,
    setup,
    submissionsNew: queues.submissions,
    gameReportsNew: queues.gameReports,
    recruitmentPending: queues.recruitment,
    reportsOpen: queues.moderation,
    ticketsOpen: queues.tickets,
    botCommandsFailed,
    bot: {
      health: botHealth(row?.recorded_at),
      recordedAt: row?.recorded_at ?? null,
      members: row?.member_count ?? 0,
      online: row?.online_users ?? 0,
    },
  };
  return NextResponse.json(body);
}
