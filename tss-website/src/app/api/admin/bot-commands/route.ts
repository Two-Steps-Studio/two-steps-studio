import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase-server";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth-helpers";
import { parseBotCommand, parseRunAt } from "@/lib/bot-commands";
import { logAdminAction } from "@/lib/admin-audit";

export async function GET() {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  const forbidden = requireRole(auth, "ADMIN");
  if (forbidden) return forbidden;

  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from("bot_commands")
    .select("id, type, status, error, payload, created_at, processed_at, run_at")
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    // Table not applied yet - report clearly instead of a raw 500, the
    // panel needs to tell the admin to run the migration.
    if (error.code === "PGRST205") {
      return NextResponse.json({ commands: [], migrationMissing: true });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ commands: data || [] });
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  const forbidden = requireRole(auth, "ADMIN");
  if (forbidden) return forbidden;

  const body = await request.json().catch(() => null);
  const parsed = parseBotCommand(body);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  // Only announcements wait for a send time; moderation and giveaways go now.
  const when = parsed.type === "announcement" ? parseRunAt(body?.run_at) : { runAt: null };
  if ("error" in when) return NextResponse.json({ error: when.error }, { status: 400 });

  const supabase = createServiceClient();
  const requestedBy = auth.profile?.id || auth.user.id;

  const { data, error } = await supabase
    .from("bot_commands")
    .insert({
      type: parsed.type,
      payload: parsed.payload,
      requested_by: requestedBy,
      ...(when.runAt ? { run_at: when.runAt } : {}),
    })
    .select()
    .single();

  if (error) {
    if (error.code === "PGRST205") {
      return NextResponse.json({ error: "Tabela bot_commands nie istnieje jeszcze w bazie - wklej db/bot_commands_schema.sql." }, { status: 503 });
    }
    if (error.code === "23514" || error.code === "PGRST204") {
      return NextResponse.json({ error: "Baza nie zna jeszcze tego polecenia - wklej src/db/rebuild-all.sql w Supabase." }, { status: 503 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await logAdminAction(supabase, {
    actorId: requestedBy,
    action: `bot.${parsed.type}`,
    target: String(parsed.payload.user_id ?? parsed.payload.channel_id ?? ""),
    detail: when.runAt ? { ...parsed.payload, run_at: when.runAt } : parsed.payload,
  });
  return NextResponse.json({ command: data });
}

/** Cancel a command that hasn't gone out yet (a scheduled announcement). */
export async function DELETE(request: Request) {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  const forbidden = requireRole(auth, "ADMIN");
  if (forbidden) return forbidden;
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id < 1) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from("bot_commands")
    .update({ status: "cancelled", processed_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "pending")
    .select("type, payload");
  if (error) return NextResponse.json({ error: "Database error" }, { status: 500 });
  if (!data?.length) return NextResponse.json({ error: "Już wysłane albo anulowane" }, { status: 409 });
  await logAdminAction(supabase, {
    actorId: auth.profile?.id || auth.user.id,
    action: "bot.cancel",
    target: String(data[0].payload?.channel_id ?? ""),
    detail: { id, type: data[0].type, title: data[0].payload?.title ?? null },
  });
  return NextResponse.json({ ok: true });
}
