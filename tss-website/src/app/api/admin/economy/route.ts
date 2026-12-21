import { NextResponse } from "next/server";
import { requireAuth, requireRole, isAuthError, type AuthContext } from "@/lib/auth-helpers";
import { createServiceClient } from "@/lib/supabase-server";
import { logAdminAction } from "@/lib/admin-audit";
import { describeDbError } from "@/lib/db-error";
import { ECONOMY_FIELDS, economyErrorMessage, ownerOnly, parseAdjustment, type EconomyAdjustment, type EconomyField } from "@/lib/economy";

// Economy corrections (/admin/economy, add-economy-adjustments.sql). Admins
// correct coins and VIP; the PLN balance is real money, Owner only.

async function admin(): Promise<AuthContext | NextResponse> {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  return requireRole(auth, "ADMIN") ?? auth;
}
const actorOf = (auth: AuthContext) => auth.profile?.id || auth.user.id;
const isOwner = (auth: AuthContext) => auth.roles.includes("OWNER");
const PROFILE_FIELDS = `id, username, avatar_url, ${Object.keys(ECONOMY_FIELDS).join(", ")}`;

function dbFailure(error: { code?: string; message?: string }) {
  const known = economyErrorMessage(error.message);
  if (known) return NextResponse.json({ error: known }, { status: 409 });
  if (error.code === "PGRST202" || error.code === "PGRST205" || error.code === "42P01") {
    return NextResponse.json({ error: "Wklej src/db/rebuild-all.sql w Supabase" }, { status: 503 });
  }
  console.error("[admin/economy]", describeDbError(error));
  return NextResponse.json({ error: "Database error" }, { status: 500 });
}

export async function GET(request: Request) {
  const auth = await admin();
  if (isAuthError(auth)) return auth;
  const userId = new URL(request.url).searchParams.get("user");
  const db = createServiceClient();

  let history = db.from("economy_adjustments").select("*").order("created_at", { ascending: false }).limit(40);
  if (userId) history = history.eq("user_id", userId);
  const [{ data: rows, error }, { data: profile }] = await Promise.all([
    history,
    userId ? db.from("profiles").select(PROFILE_FIELDS).eq("id", userId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (error) return dbFailure(error);

  // Names for who was changed and who changed it, and which rows are undone.
  const list = (rows ?? []) as Omit<EconomyAdjustment, "reverted">[];
  const ids = [...new Set(list.flatMap((r) => [r.user_id, r.actor_id]))];
  const [{ data: names }, { data: undone }] = await Promise.all([
    ids.length ? db.from("profiles").select("id, username").in("id", ids) : Promise.resolve({ data: [] }),
    list.length ? db.from("economy_adjustments").select("reverts").in("reverts", list.map((r) => r.id)) : Promise.resolve({ data: [] }),
  ]);
  const name = new Map((names ?? []).map((p: { id: string; username: string | null }) => [p.id, p.username]));
  const reverted = new Set((undone ?? []).map((r: { reverts: number }) => r.reverts));
  const adjustments: EconomyAdjustment[] = list.map((r) => ({
    ...r,
    delta: r.delta === null ? null : Number(r.delta),
    username: name.get(r.user_id) ?? null,
    actor_name: name.get(r.actor_id) ?? null,
    reverted: reverted.has(r.id),
  }));
  return NextResponse.json({ profile, adjustments, canPln: isOwner(auth) });
}

export async function POST(request: Request) {
  const auth = await admin();
  if (isAuthError(auth)) return auth;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const db = createServiceClient();
  const actor = actorOf(auth);

  if (body && "revert" in body) {
    const id = Number(body.revert);
    if (!Number.isSafeInteger(id) || id < 1) return NextResponse.json({ error: "Bad request" }, { status: 400 });
    const { data: orig } = await db.from("economy_adjustments").select("field, user_id").eq("id", id).maybeSingle();
    if (!orig) return NextResponse.json({ error: "Nie ma takiej zmiany" }, { status: 404 });
    if (ownerOnly(orig.field as EconomyField) && !isOwner(auth)) return NextResponse.json({ error: "Saldo PLN zmienia tylko Owner" }, { status: 403 });
    const { data, error } = await db.rpc("admin_revert_economy", { p_id: id, p_actor: actor });
    if (error) return dbFailure(error);
    await logAdminAction(db, { actorId: actor, action: "economy.revert", target: orig.user_id, detail: { id, field: orig.field } });
    return NextResponse.json({ adjustment: data });
  }

  const userId = typeof body?.user_id === "string" ? body.user_id : "";
  if (!userId || userId.length > 64) return NextResponse.json({ error: "Wybierz użytkownika" }, { status: 400 });
  const input = parseAdjustment(body);
  if ("error" in input) return NextResponse.json({ error: input.error }, { status: 400 });
  if (ownerOnly(input.field) && !isOwner(auth)) return NextResponse.json({ error: "Saldo PLN zmienia tylko Owner" }, { status: 403 });

  const { data, error } = await db.rpc("admin_adjust_economy", {
    p_user: userId, p_field: input.field, p_delta: input.delta, p_flag: input.flag, p_reason: input.reason, p_actor: actor,
  });
  if (error) return dbFailure(error);
  await logAdminAction(db, {
    actorId: actor, action: "economy.adjust", target: userId,
    detail: { field: input.field, delta: input.delta, flag: input.flag, reason: input.reason },
  });
  return NextResponse.json({ adjustment: data });
}
