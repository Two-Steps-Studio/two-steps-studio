import { NextResponse } from "next/server";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth-helpers";
import { getQueueCounts } from "@/lib/admin-queues-server";
import type { AdminBadges } from "@/lib/admin-panels";

// The numbers next to the queues in the admin menu.
export async function GET() {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  const denied = requireRole(auth, "MODERATOR");
  if (denied) return denied;
  const q = await getQueueCounts();
  const badges: AdminBadges = { submissions: q.submissions, recruitment: q.recruitment, gameReports: q.gameReports, moderation: q.moderation, tickets: q.tickets };
  return NextResponse.json(badges, { headers: { "Cache-Control": "private, max-age=60" } });
}
