import { NextResponse } from "next/server";
import { requireAuth, requireRole, isAuthError, type AuthContext } from "@/lib/auth-helpers";
import { createServiceClient } from "@/lib/supabase-server";
import { logAdminAction } from "@/lib/admin-audit";
import { describeDbError } from "@/lib/db-error";
import { eventAnnouncements, parseEventInput, type AdminEvent } from "@/lib/events";

// Community events (/admin/events). Tables are the bot's (e_sport_events,
// event_participants), written with the service role after the admin check.

async function admin(): Promise<AuthContext | NextResponse> {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  return requireRole(auth, "ADMIN") ?? auth;
}
const actorOf = (auth: AuthContext) => auth.profile?.id || auth.user.id;

export async function GET() {
  const auth = await admin();
  if (isAuthError(auth)) return auth;
  const db = createServiceClient();
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { data: events, error } = await db
    .from("e_sport_events")
    .select("id, name, description, event_date, max_participants")
    .gte("event_date", since)
    .order("event_date", { ascending: true })
    .limit(30);
  if (error) {
    console.error("[admin/events]", describeDbError(error));
    return NextResponse.json({ error: "Nie udało się wczytać eventów" }, { status: 500 });
  }
  const ids = (events ?? []).map((e) => e.id);
  const { data: people } = ids.length
    ? await db.from("event_participants").select("event_id, user_id, username").in("event_id", ids)
    : { data: [] };
  const list: AdminEvent[] = (events ?? []).map((e) => ({
    ...e,
    participants: (people ?? []).filter((p) => p.event_id === e.id).map(({ user_id, username }) => ({ user_id, username })),
  }));
  return NextResponse.json({ events: list });
}

export async function POST(request: Request) {
  const auth = await admin();
  if (isAuthError(auth)) return auth;
  const input = parseEventInput(await request.json().catch(() => null));
  if ("error" in input) return NextResponse.json({ error: input.error }, { status: 400 });
  const db = createServiceClient();
  const actor = actorOf(auth);

  const { data, error } = await db
    .from("e_sport_events")
    .insert({ name: input.name, description: input.description, event_date: input.event_date, max_participants: input.max_participants })
    .select("id")
    .single();
  if (error || !data) {
    console.error("[admin/events]", error && describeDbError(error));
    return NextResponse.json({ error: "Nie udało się dodać eventu" }, { status: 500 });
  }
  const announcements = eventAnnouncements(data.id, input);
  let queued = true;
  if (announcements.length) {
    const { error: queueError } = await db.from("bot_commands").insert(
      announcements.map((a) => ({ type: "announcement", payload: a.payload, requested_by: actor, ...(a.run_at ? { run_at: a.run_at } : {}) })),
    );
    queued = !queueError; // e.g. run_at missing before add-scheduled-announcements.sql
  }
  await logAdminAction(db, { actorId: actor, action: "event.create", target: input.name, detail: { id: data.id, event_date: input.event_date } });
  return NextResponse.json({ ok: true, id: data.id, queued });
}

export async function DELETE(request: Request) {
  const auth = await admin();
  if (isAuthError(auth)) return auth;
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id < 1) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const db = createServiceClient();

  // Participants first: the bot's tables may have no ON DELETE CASCADE.
  const { error: peopleError } = await db.from("event_participants").delete().eq("event_id", id);
  if (peopleError) return NextResponse.json({ error: "Database error" }, { status: 500 });
  const { data, error } = await db.from("e_sport_events").delete().eq("id", id).select("name");
  if (error) return NextResponse.json({ error: "Database error" }, { status: 500 });
  if (!data?.length) return NextResponse.json({ error: "Not found" }, { status: 404 });
  // Its reminder must not go out for an event that no longer exists.
  await db.from("bot_commands").update({ status: "cancelled", processed_at: new Date().toISOString() })
    .eq("status", "pending").eq("type", "announcement").eq("payload->>event_id", String(id));
  await logAdminAction(db, { actorId: actorOf(auth), action: "event.delete", target: data[0].name, detail: { id } });
  return NextResponse.json({ ok: true });
}
