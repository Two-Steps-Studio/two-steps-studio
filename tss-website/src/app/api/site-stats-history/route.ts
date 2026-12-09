import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase-server";

type PresenceRow = {
  session_id: string;
  user_id: string | null;
  seen_at: string;
};
type DiscordOnlineRow = {
  online_count: number;
  recorded_at: string;
};

// GET() takes no request params (no cookies/headers/searchParams), so
// without this Next.js can treat the route as static and cache the
// response indefinitely - every other stats route here already has this;
// this one was missing it, which is why the 24h chart never updated no
// matter how often the dashboard polled it.
export const dynamic = "force-dynamic";

// The chart has 15-minute buckets and every home page visit asks for it, so
// one result is shared for 5 minutes (per process, like the /api/stats cache).
const CACHE_MS = 5 * 60 * 1000;
let cached: { at: number; body: unknown } | null = null;

// Stops at MAX_ROWS so a traffic spike can't make one request pull an
// unbounded table into memory; the chart then undercounts the newest buckets.
const PAGE_ROWS = 1000;
const MAX_ROWS = 50_000;

/** Every row of a query, page by page, until a page comes back empty. */
async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const rows: T[] = [];
  while (rows.length < MAX_ROWS) {
    const { data, error } = await page(rows.length, rows.length + PAGE_ROWS - 1);
    if (error) {
      console.error("[site-stats-history] query failed:", error.message);
      break;
    }
    if (!data || data.length === 0) break;
    rows.push(...data);
  }
  return rows;
}

export async function GET() {
  if (cached && Date.now() - cached.at < CACHE_MS) return NextResponse.json(cached.body);
  // Public, read-only aggregate history (only bucketed counts are ever
  // returned, never raw session/user IDs) - used the session-bound anon
  // client before, and site_presence has RLS with no anon-read policy
  // (verified live: an anon-key SELECT returns [] against a table that
  // actually has hundreds of rows via the service client), so the 24h
  // activity chart was always empty for every visitor. Same fix already
  // applied to get_unified_stats() this session.
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return NextResponse.json(
      { error: "Site stats unavailable - contact administrator" },
      { status: 503 }
    );
  }
  const now = Date.now();
  const windowMs = 24 * 60 * 60 * 1000;
  const bucketMs = 15 * 60 * 1000;
  const start = new Date(now - windowMs).toISOString();

  // Presence counts and Discord history run in parallel. Row reads are paged:
  // PostgREST returns at most max_rows (1000 by default) per request, and
  // discord_online_history alone gets 1440 rows a day (the bot appends one
  // every 60s, see db/discord_online_history_schema.sql), so a single
  // request silently dropped the newest hours of the chart.
  const [presenceBuckets, safeDiscordData] = await Promise.all([
    supabase.rpc("site_presence_buckets", { p_start: start, p_bucket_seconds: bucketMs / 1000 }),
    // Merged in below so this chart's numbers agree with the "Online" tile
    // elsewhere on the site, which combines Discord + website sessions.
    fetchAllRows<DiscordOnlineRow>((from, to) =>
      supabase
        .from("discord_online_history")
        .select("online_count,recorded_at")
        .gte("recorded_at", start)
        .order("recorded_at", { ascending: true })
        .range(from, to)
    ),
  ]);
  // Counted in SQL (add-site-presence-buckets.sql); until that function
  // exists on the database, every row is fetched and counted here instead.
  const sqlBuckets = presenceBuckets.error
    ? null
    : (presenceBuckets.data as { bucket: string; total: number; logged_in: number; anonymous: number }[]);
  const safeData = sqlBuckets ? [] : await fetchAllRows<PresenceRow>((from, to) =>
      supabase
        .from("site_presence")
        .select("session_id,user_id,seen_at")
        .gte("seen_at", start)
        .order("seen_at", { ascending: true })
        .order("session_id", { ascending: true })
        .range(from, to)
  );

  const bucketStart = (ts: number) => Math.floor(ts / bucketMs) * bucketMs;
  const endBucket = bucketStart(now);
  const startBucket = endBucket - windowMs;

  const sqlCounts = new Map((sqlBuckets ?? []).map((r) => [new Date(r.bucket).getTime(), r]));
  const totalMap = new Map<number, Set<string>>();
  const loggedMap = new Map<number, Set<string>>();
  const anonMap = new Map<number, Set<string>>();

  for (const row of safeData) {
    const t = new Date(row.seen_at).getTime();
    const b = bucketStart(t);
    if (b < startBucket || b > endBucket) continue;
    const totalSet = totalMap.get(b) ?? new Set<string>();
    totalSet.add(row.session_id);
    totalMap.set(b, totalSet);
    if (row.user_id) {
      const s = loggedMap.get(b) ?? new Set<string>();
      s.add(row.session_id);
      loggedMap.set(b, s);
    } else {
      const s = anonMap.get(b) ?? new Set<string>();
      s.add(row.session_id);
      anonMap.set(b, s);
    }
  }

  // Discord online is a point-in-time snapshot (not distinct sessions like
  // site_presence), so each bucket takes the most recent reading within
  // it rather than counting/summing - rows are ascending, so later ones
  // simply overwrite earlier ones in the same bucket.
  const discordOnlineMap = new Map<number, number>();
  for (const row of safeDiscordData) {
    const t = new Date(row.recorded_at).getTime();
    const b = bucketStart(t);
    if (b < startBucket || b > endBucket) continue;
    discordOnlineMap.set(b, row.online_count);
  }

  const buckets: { t: string; total: number; logged_in: number; anonymous: number; discord_online: number }[] = [];
  let lastKnownDiscordOnline = 0;
  for (let b = startBucket; b <= endBucket; b += bucketMs) {
    if (discordOnlineMap.has(b)) lastKnownDiscordOnline = discordOnlineMap.get(b)!;
    buckets.push({
      t: new Date(b).toISOString(),
      total: Number(sqlCounts.get(b)?.total ?? totalMap.get(b)?.size ?? 0),
      logged_in: Number(sqlCounts.get(b)?.logged_in ?? loggedMap.get(b)?.size ?? 0),
      anonymous: Number(sqlCounts.get(b)?.anonymous ?? anonMap.get(b)?.size ?? 0),
      // Carries forward the last known reading into buckets with no
      // discord_online_history row (the bot only writes one every 60s,
      // so most 15-min buckets contain several - this only matters for
      // any gap), rather than dropping to 0 between readings.
      discord_online: lastKnownDiscordOnline,
    });
  }

  const body = { buckets, bucket_minutes: 15, window_hours: 24 };
  cached = { at: Date.now(), body };
  return NextResponse.json(body);
}
