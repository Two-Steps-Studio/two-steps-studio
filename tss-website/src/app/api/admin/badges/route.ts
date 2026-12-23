import { NextResponse } from "next/server";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth-helpers";
import { createServiceClient } from "@/lib/supabase-server";
import type { AdminBadges } from "@/lib/admin-panels";

// The numbers next to the queues in the admin menu. The same for every staff
// member, so one result serves everyone for a minute: the menu is on every
// admin page and the database is small (tss-supabase-load).
const TTL_MS = 60_000;
let cached: { at: number; badges: AdminBadges } | null = null;

async function readBadges(): Promise<AdminBadges> {
  const db = createServiceClient();
  const head = { count: "exact" as const, head: true };
  const n = async (q: PromiseLike<{ count: number | null; error: unknown }>) => {
    const { count, error } = await q;
    return error ? 0 : count ?? 0; // a table not created yet counts as empty
  };
  const [submissions, recruitment, gameReports, moderation, tickets] = await Promise.all([
    n(db.from("submissions").select("id", head).eq("status", "new")),
    n(db.from("recruitment_applications").select("id", head).eq("status", "pending")),
    n(db.from("game_reports").select("id", head).eq("status", "new")),
    n(db.from("reports").select("id", head).eq("status", "open")),
    n(db.from("tickets").select("id", head).eq("status", "open")),
  ]);
  return { submissions: submissions + recruitment, gameReports, moderation, tickets };
}

export async function GET() {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  const denied = requireRole(auth, "MODERATOR");
  if (denied) return denied;
  if (!cached || Date.now() - cached.at > TTL_MS) cached = { at: Date.now(), badges: await readBadges() };
  return NextResponse.json(cached.badges, { headers: { "Cache-Control": "private, max-age=60" } });
}
