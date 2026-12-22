import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient, createServiceClient } from "@/lib/supabase-server";
import { presenceWrites } from "@/lib/presence-writes";

export const dynamic = "force-dynamic";

export async function GET() {
  const cookieStore = await cookies();
  let sessionId = cookieStore.get("site_session_id")?.value;

  if (!sessionId) {
    sessionId = crypto.randomUUID();
  }

  // presence-ping.tsx calls this every 60s from every page (presenceWrites
  // decides which of those pings reach the database) - it's the only
  // write path for "online now" stats. This used to be a no-op ("Don't use
  // Supabase in API routes"), so online-user counts on the homepage/sidebar
  // never reflected real traffic despite the ping firing the whole time.
  // site_sessions is an upsert (one row per session, latest last_seen) for
  // the current online count; site_presence is append-only, used by
  // site-stats-history for the 24h chart. Service client so this works for
  // anonymous visitors regardless of RLS on these tables.
  try {
    const supabase = await createClient();
    // getClaims() verifies the JWT locally when the project uses asymmetric
    // signing keys (and falls back to getUser() otherwise), so a signed-in
    // tab's ping no longer costs a Supabase Auth round trip every minute.
    const { data: claims } = await supabase.auth.getClaims();
    const userId = claims?.claims?.sub ?? null;

    const at = Date.now();
    const due = presenceWrites(sessionId, userId, at);
    if (due.session || due.presence) {
      const service = createServiceClient();
      const now = new Date(at).toISOString();
      const [session, presence] = await Promise.all([
        due.session
          ? service.from("site_sessions").upsert(
              { session_id: sessionId, user_id: userId, last_seen: now },
              { onConflict: "session_id" }
            )
          : null,
        due.presence
          ? service.from("site_presence").insert({ session_id: sessionId, user_id: userId, seen_at: now })
          : null,
      ]);
      due.done({ session: !!session && !session.error, presence: !!presence && !presence.error });
      const error = session?.error ?? presence?.error;
      if (error) console.error("[ping] presence write failed:", error.message);
    }
  } catch (err) {
    console.error("[ping] presence write failed:", err);
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set("site_session_id", sessionId, {
    path: "/",
    httpOnly: false,
    sameSite: "lax",
  });
  return res;
}
