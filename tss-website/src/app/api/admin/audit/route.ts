import { NextResponse } from "next/server";
import { requireAuth, requireAdmin, isAuthError } from "@/lib/auth-helpers";
import { createServiceClient } from "@/lib/supabase-server";

// The last 100 changes made in /admin (admin_audit_log), with the actor's
// username. missing = the table is not in the database yet.
export async function GET() {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  const denied = requireAdmin(auth);
  if (denied) return denied;

  const db = createServiceClient();
  const { data, error } = await db
    .from("admin_audit_log")
    .select("id, actor_id, action, target, detail, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") return NextResponse.json({ entries: [], missing: true });
    return NextResponse.json({ error: "Nie udało się wczytać dziennika" }, { status: 500 });
  }

  const ids = Array.from(new Set((data || []).flatMap((r) => [r.actor_id, r.target]).filter((v): v is string => typeof v === "string" && /^[\w-]{1,64}$/.test(v))));
  const { data: people } = ids.length
    ? await db.from("profiles").select("id, username, discord_id").or(`id.in.(${ids.join(",")}),discord_id.in.(${ids.join(",")})`)
    : { data: [] };
  const names = new Map<string, string>();
  for (const p of people || []) {
    if (p.username) {
      names.set(p.id, p.username);
      if (p.discord_id) names.set(p.discord_id, p.username);
    }
  }

  return NextResponse.json({
    entries: (data || []).map((r) => ({
      ...r,
      actor: names.get(r.actor_id) ?? r.actor_id,
      target_name: r.target ? names.get(r.target) ?? null : null,
    })),
  });
}
