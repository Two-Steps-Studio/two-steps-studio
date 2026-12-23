import { NextResponse } from "next/server";
import { requireAuth, requireAdmin, isAuthError } from "@/lib/auth-helpers";
import { createServiceClient } from "@/lib/supabase-server";
import { auditKindFilter, isAuditKind } from "@/lib/admin-audit";

// The last 100 changes made in /admin (admin_audit_log), with the actor's
// username. missing = the table is not in the database yet.
// ?kind= one of AUDIT_KINDS, ?who= a username: changes made by or to them.
export async function GET(request: Request) {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  const denied = requireAdmin(auth);
  if (denied) return denied;

  const params = new URL(request.url).searchParams;
  const kind = params.get("kind");
  // Letters, digits, _ . - only: the value goes into a PostgREST or() filter.
  const who = (params.get("who") ?? "").replace(/[^\p{L}\p{N}_.-]/gu, "").slice(0, 32);

  const db = createServiceClient();
  let query = db
    .from("admin_audit_log")
    .select("id, actor_id, action, target, detail, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (isAuditKind(kind)) query = query.or(auditKindFilter(kind));
  if (who) {
    const pattern = `*${who}*`;
    const { data: found } = await db.from("profiles").select("id, discord_id")
      .or(`username.ilike.${pattern},handle.ilike.${pattern}`).limit(20);
    const ids = (found ?? []).flatMap((p) => [p.id, p.discord_id]).filter((v): v is string => typeof v === "string" && /^[\w-]{1,64}$/.test(v));
    if (ids.length === 0) return NextResponse.json({ entries: [] });
    query = query.or(`actor_id.in.(${ids.join(",")}),target.in.(${ids.join(",")})`);
  }
  const { data, error } = await query;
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
