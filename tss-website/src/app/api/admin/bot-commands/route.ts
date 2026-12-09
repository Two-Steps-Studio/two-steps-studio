import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase-server";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth-helpers";
import { parseBotCommand } from "@/lib/bot-commands";
import { logAdminAction } from "@/lib/admin-audit";

export async function GET() {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  const forbidden = requireRole(auth, "ADMIN");
  if (forbidden) return forbidden;

  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from("bot_commands")
    .select("id, type, status, error, payload, created_at, processed_at")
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

  const parsed = parseBotCommand(await request.json().catch(() => null));
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const supabase = createServiceClient();
  const requestedBy = auth.profile?.id || auth.user.id;

  const { data, error } = await supabase
    .from("bot_commands")
    .insert({
      type: parsed.type,
      payload: parsed.payload,
      requested_by: requestedBy,
    })
    .select()
    .single();

  if (error) {
    if (error.code === "PGRST205") {
      return NextResponse.json({ error: "Tabela bot_commands nie istnieje jeszcze w bazie - wklej db/bot_commands_schema.sql." }, { status: 503 });
    }
    if (error.code === "23514") {
      return NextResponse.json({ error: "Baza nie zna jeszcze tego polecenia - wklej src/db/rebuild-all.sql w Supabase." }, { status: 503 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await logAdminAction(supabase, {
    actorId: requestedBy,
    action: `bot.${parsed.type}`,
    target: String(parsed.payload.user_id ?? parsed.payload.channel_id ?? ""),
    detail: parsed.payload,
  });
  return NextResponse.json({ command: data });
}
