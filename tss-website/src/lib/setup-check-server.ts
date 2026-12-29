import type { SupabaseClient } from "@supabase/supabase-js";
import { setupItems, type SetupItem, type SetupProbes } from "@/lib/setup-check";

// Whether the migrations the panel needs have run, probed with one empty
// read each. A migration does not un-run, so a full answer is kept for good
// and a partial one for 10 minutes (then probed again after a paste).
let known: { at: number; probes: SetupProbes } | null = null;
const RECHECK_MS = 10 * 60_000;

async function probe(db: SupabaseClient, table: string, column = "*") {
  const { error } = await db.from(table).select(column).limit(0);
  return !error;
}

export async function getSetupItems(db: SupabaseClient): Promise<SetupItem[]> {
  const complete = known && Object.values(known.probes).every(Boolean);
  if (!known || (!complete && Date.now() - known.at > RECHECK_MS)) {
    const [memberSync, studioStatus, scheduled, economy, guidonLinks, recruitment] = await Promise.all([
      probe(db, "role_mappings"),
      probe(db, "studio_status"),
      probe(db, "bot_commands", "run_at"),
      probe(db, "economy_adjustments"),
      probe(db, "game_reports", "guidon_task_id"),
      probe(db, "recruitment_roles"),
    ]);
    known = { at: Date.now(), probes: { memberSync, studioStatus, scheduled, economy, guidonLinks, recruitment } };
  }
  return setupItems(known.probes, process.env);
}
