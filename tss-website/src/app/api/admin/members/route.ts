import { NextResponse } from "next/server";
import { requireAuth, requireRole, isAuthError, type AuthContext } from "@/lib/auth-helpers";
import { createServiceClient } from "@/lib/supabase-server";
import { describeDbError } from "@/lib/db-error";
import { logAdminAction } from "@/lib/admin-audit";
import { isMissingTable } from "@/lib/game-reports";
import { memberChangeRefusal, parseMemberChange } from "@/lib/members";
import { adminIds, applyMemberChange, listMembers, queueMemberSync } from "@/lib/members-server";

// /admin/members: everyone in the studio, their teams and site roles, kept
// in step with Discord (add-member-sync.sql). ADMIN and up; the service role
// is the only writer, every change goes to admin_audit_log and queues a
// member_sync for the bot.

async function admin(): Promise<AuthContext | NextResponse> {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  return requireRole(auth, "ADMIN") ?? auth;
}
const actorOf = (auth: AuthContext) => auth.profile?.id || auth.user.id;
const dbError = (error: unknown) => {
  console.error("[admin/members]", describeDbError(error));
  return NextResponse.json({ error: "Database error" }, { status: 500 });
};

export async function GET(request: Request) {
  const auth = await admin();
  if (isAuthError(auth)) return auth;
  const search = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 40);
  try {
    const viewer = { id: actorOf(auth), isOwner: auth.roles.includes("OWNER") };
    return NextResponse.json({ ...(await listMembers(createServiceClient(), search)), viewer });
  } catch (error) {
    if (isMissingTable(error as { code?: string })) return NextResponse.json({ missing: true, members: [], teams: [], mappings: [], guildRoles: [] });
    return dbError(error);
  }
}

export async function POST(request: Request) {
  const auth = await admin();
  if (isAuthError(auth)) return auth;
  const parsed = parseMemberChange(await request.json().catch(() => null));
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { userIds, change } = parsed;
  const db = createServiceClient();
  const actor = actorOf(auth);

  try {
    const { data: found, error } = await db.from("profiles").select("id").in("id", userIds);
    if (error) return dbError(error);
    if ((found ?? []).length !== userIds.length) return NextResponse.json({ error: "Nie ma takiej osoby" }, { status: 404 });

    const admins = await adminIds(db, userIds);
    const refusal = memberChangeRefusal(
      change,
      { id: actor, isOwner: auth.roles.includes("OWNER") },
      userIds.map((id) => ({ id, isAdmin: admins.has(id) })),
    );
    if (refusal) return NextResponse.json({ error: refusal }, { status: 403 });

    await applyMemberChange(db, change, userIds);
    let welcome: string | undefined;
    if (change.action === "admit") {
      const { data: team } = await db.from("teams").select("name").eq("id", change.team_id).maybeSingle();
      welcome = team?.name ?? undefined;
    }
    const queued = await queueMemberSync(db, userIds, actor, welcome);
    await logAdminAction(db, { actorId: actor, action: `member.${change.action}`, target: userIds.join(","), detail: { ...change } });
    return NextResponse.json({ ok: true, queued });
  } catch (error) {
    return dbError(error);
  }
}
