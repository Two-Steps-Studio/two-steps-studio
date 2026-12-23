import { createServiceClient } from "@/lib/supabase-server";

// How many items wait in each admin queue. The same for every staff member
// and read on every admin page (the menu badges and the pulpit), so one
// result serves everyone for a minute (tss-supabase-load: the database is small).
export interface QueueCounts {
  submissions: number;
  recruitment: number;
  gameReports: number;
  moderation: number;
  tickets: number;
}

const TTL_MS = 60_000;
let cached: { at: number; value: Promise<QueueCounts> } | null = null;

async function read(): Promise<QueueCounts> {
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
  return { submissions, recruitment, gameReports, moderation, tickets };
}

/** Cached for a minute; parallel callers share one read. */
export function getQueueCounts(): Promise<QueueCounts> {
  if (!cached || Date.now() - cached.at > TTL_MS) {
    const value = read();
    value.catch(() => { if (cached?.value === value) cached = null; });
    cached = { at: Date.now(), value };
  }
  return cached.value;
}
