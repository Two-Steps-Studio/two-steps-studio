import type { SupabaseClient } from "@supabase/supabase-js";

// One row in admin_audit_log (add-admin-tools.sql) per change made in
// /admin. Best-effort: the change already happened, so a missing table or a
// failed insert is logged on the server and never fails the request.
export async function logAdminAction(
  db: SupabaseClient,
  entry: { actorId: string; action: string; target?: string | null; detail?: Record<string, unknown> },
) {
  const { error } = await db.from("admin_audit_log").insert({
    actor_id: entry.actorId,
    action: entry.action,
    target: entry.target ?? null,
    detail: entry.detail ?? {},
  });
  if (error && error.code !== "PGRST205" && error.code !== "42P01") {
    console.error("[admin-audit] insert failed:", error.message);
  }
}

// Only the columns whose value really changed, as { col: [before, after] }.
export function changedFields(before: Record<string, unknown>, after: Record<string, unknown>) {
  const diff: Record<string, [unknown, unknown]> = {};
  for (const [key, value] of Object.entries(after)) {
    if (before[key] !== value) diff[key] = [before[key] ?? null, value];
  }
  return diff;
}
