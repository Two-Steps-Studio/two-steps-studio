import { NextResponse } from "next/server";
import { z } from "zod";
import { logAdminAction } from "@/lib/admin-audit";
import { requireAdmin, requireAuth, isAuthError, type AuthContext } from "@/lib/auth-helpers";
import { ROLE_COLUMNS, isMissingRecruitmentSql } from "@/lib/recruitment";
import { roleSchema } from "@/lib/recruitment-schema";
import { createServiceClient } from "@/lib/supabase-server";

// The ads on /recruitment, ADMIN and up. An ad is public the moment it is
// open, so team leads do not write them.

const idSchema = z.string().uuid();

async function admin(): Promise<AuthContext | NextResponse> {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  return requireAdmin(auth) ?? auth;
}

function answer(error: { code?: string; message: string } | null, rows: unknown[] | null) {
  if (isMissingRecruitmentSql(error)) return NextResponse.json({ error: "Najpierw wklej src/db/rebuild-all.sql w Supabase." }, { status: 409 });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!rows?.length) return NextResponse.json({ error: "Nie ma takiego ogłoszenia." }, { status: 404 });
  return NextResponse.json({ role: rows[0] });
}

/** Adds an ad, or saves the one named by ?id=. */
export async function PUT(request: Request) {
  const auth = await admin();
  if (auth instanceof NextResponse) return auth;
  const rawId = new URL(request.url).searchParams.get("id");
  const id = rawId === null ? null : idSchema.safeParse(rawId);
  const parsed = roleSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || (id && !id.success)) return NextResponse.json({ error: "Sprawdź pola: tytuł, opis i dział są wymagane." }, { status: 400 });

  const db = createServiceClient();
  const table = db.from("recruitment_roles");
  const { data, error } = await (id ? table.update(parsed.data).eq("id", id.data!) : table.insert(parsed.data)).select(ROLE_COLUMNS);
  const saved = data?.[0] as { id: string } | undefined;
  if (saved) {
    await logAdminAction(db, {
      actorId: auth.profile?.id ?? auth.user.id, action: id ? "recruitment.role.update" : "recruitment.role.create",
      target: saved.id, detail: { title: parsed.data.title_pl, open: parsed.data.open },
    });
  }
  return answer(error, data);
}

/** Applications to a removed ad stay, with the role's name in them. */
export async function DELETE(request: Request) {
  const auth = await admin();
  if (auth instanceof NextResponse) return auth;
  const id = idSchema.safeParse(new URL(request.url).searchParams.get("id"));
  if (!id.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const db = createServiceClient();
  const { data, error } = await db.from("recruitment_roles").delete().eq("id", id.data).select("id, title_pl");
  if (data?.length) {
    await logAdminAction(db, { actorId: auth.profile?.id ?? auth.user.id, action: "recruitment.role.delete", target: id.data, detail: { title: data[0].title_pl } });
  }
  return answer(error, data);
}
