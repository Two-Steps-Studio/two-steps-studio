import { cache } from "react";
import { connection } from "next/server";
import { createClient, createPublicClient, readAsVisitor } from "@/lib/supabase-server";
import { sharedCache } from "@/lib/shared-cache";
import { JOURNAL_COLUMNS, type JournalEntry, type JournalKind } from "@/lib/journal";
import { describeDbError } from "@/lib/db-error";
import { ilikeAny } from "@/lib/search";

// Only published entries (published_at set and not in the future), the same
// gate api/news uses. createClient() stays outside the try: see
// projects-data.ts.

const nowIso = () => new Date().toISOString();

// Published entries are the same for every visitor, so the list is read
// with the anon client and shared for a minute (see shared-cache.ts).
// connection() keeps the pages that call this rendered per request.
export async function listJournal(opts: { kind?: JournalKind; projectId?: string; limit?: number } = {}) {
  await connection();
  const key = `journal:${opts.kind ?? ""}:${opts.projectId ?? ""}:${opts.limit ?? 30}`;
  try {
    return await sharedCache(key, 60_000, async () => {
      let q = createPublicClient()
        .from("news")
        .select(JOURNAL_COLUMNS)
        .not("published_at", "is", null)
        .lte("published_at", nowIso());
      if (opts.kind) q = q.eq("kind", opts.kind);
      if (opts.projectId) q = q.eq("project_id", opts.projectId);
      const { data, error } = await q.order("published_at", { ascending: false }).limit(opts.limit ?? 30);
      if (error) throw error;
      return (data ?? []) as unknown as JournalEntry[];
    });
  } catch (error) {
    console.error("[journal] list failed:", describeDbError(error));
    throw error; // the Journal page and the RSS feed answer 500, never "no entries"
  }
}

/** Search: published entries whose title contains the term (see lib/search). */
export async function searchJournal(term: string, limit = 12): Promise<JournalEntry[]> {
  const supabase = await createClient();
  try {
    const { data, error } = await supabase
      .from("news")
      .select(JOURNAL_COLUMNS)
      .not("published_at", "is", null)
      .lte("published_at", nowIso())
      .or(ilikeAny(["title", "title_en"], term))
      .order("published_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []) as unknown as JournalEntry[];
  } catch (error) {
    console.error("[journal] search failed:", describeDbError(error));
    throw error;
  }
}

export const getJournalEntry = cache(async (slug: string): Promise<JournalEntry | null> => {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 100) return null;
  await connection();
  try {
    return await readAsVisitor(`journal:${slug}`, async (db) => {
      const { data, error } = await db
        .from("news")
        .select(JOURNAL_COLUMNS)
        .eq("slug", slug)
        .not("published_at", "is", null)
        .lte("published_at", nowIso())
        .maybeSingle();
      if (error) throw error;
      return (data as unknown as JournalEntry) ?? null;
    });
  } catch (error) {
    console.error(`[journal] get ${slug} failed:`, describeDbError(error));
    // A failed query is not "no such page": a 404 here during a database
    // outage tells search engines the page is gone. The error page answers 500.
    throw error;
  }
});

/** Old /news/<id> links: the entry's slug. */
export async function getJournalSlugById(id: string): Promise<string | null> {
  if (!/^\d+$/.test(id)) return null;
  const supabase = await createClient();
  try {
    const { data } = await supabase.from("news").select("slug").eq("id", id).maybeSingle();
    return (data?.slug as string | undefined) ?? null;
  } catch {
    return null;
  }
}
