import { NextResponse } from "next/server";
import { requireAuth, requireRole, isAuthError, type AuthContext } from "@/lib/auth-helpers";
import { createServiceClient } from "@/lib/supabase-server";
import { describeDbError } from "@/lib/db-error";
import { logAdminAction } from "@/lib/admin-audit";
import { parseRoleMapping } from "@/lib/members";

// Which Discord role stands for which team or site role (role_mappings,
// add-member-sync.sql). A new mapping queues role_mapping_sync: the bot
// merges who holds the role on Discord with who has the place on the site.
// Owner only: a mapping decides who gets the panel.

async function owner(): Promise<AuthContext | NextResponse> {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  return requireRole(auth, "OWNER") ?? auth;
}
const actorOf = (auth: AuthContext) => auth.profile?.id || auth.user.id;

export async function POST(request: Request) {
  const auth = await owner();
  if (isAuthError(auth)) return auth;
  const mapping = parseRoleMapping(await request.json().catch(() => null));
  if ("error" in mapping) return NextResponse.json({ error: mapping.error }, { status: 400 });
  const db = createServiceClient();

  const { error } = await db.from("role_mappings").insert(mapping);
  if (error) {
    if (error.code === "23505") return NextResponse.json({ error: "Ta rola albo to miejsce ma już przypisanie" }, { status: 409 });
    if (error.code === "PGRST205" || error.code === "42P01") return NextResponse.json({ error: "Wklej src/db/rebuild-all.sql w Supabase" }, { status: 503 });
    console.error("[admin/role-mappings]", describeDbError(error));
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }
  const actor = actorOf(auth);
  const { error: queueError } = await db.from("bot_commands").insert({
    type: "role_mapping_sync", payload: { discord_role_id: mapping.discord_role_id }, requested_by: actor,
  });
  await logAdminAction(db, { actorId: actor, action: "role_mapping.add", target: mapping.discord_role_id, detail: { ...mapping } });
  return NextResponse.json({ ok: true, queued: !queueError });
}

export async function DELETE(request: Request) {
  const auth = await owner();
  if (isAuthError(auth)) return auth;
  const roleId = new URL(request.url).searchParams.get("role") ?? "";
  if (!/^\d{15,20}$/.test(roleId)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const db = createServiceClient();
  const { data, error } = await db.from("role_mappings").delete().eq("discord_role_id", roleId).select("discord_role_id");
  if (error) return NextResponse.json({ error: "Database error" }, { status: 500 });
  if (!data?.length) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await logAdminAction(db, { actorId: actorOf(auth), action: "role_mapping.remove", target: roleId });
  return NextResponse.json({ ok: true });
}
