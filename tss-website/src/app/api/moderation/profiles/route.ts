import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase-server";
import { requireAuth, requireRole, isAuthError, type AuthContext } from "@/lib/auth-helpers";
import { getProfileId } from "@/lib/profile-id";
import { describeDbError } from "@/lib/db-error";
import { logAdminAction } from "@/lib/admin-audit";
import { parseProfileModeration, uploadedAvatarPath } from "@/lib/profile-moderation";
import { isStaffProfile, listProfiles } from "@/lib/profile-moderation-server";

// Inappropriate nicks and profile pictures (add-profile-moderation.sql).
// MODERATOR and up, like the reports queue next door; admins and the Owner
// can be moderated only by the Owner.

async function moderator(): Promise<AuthContext | NextResponse> {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  return requireRole(auth, "MODERATOR") ?? auth;
}

// Column or function missing: the migration has not run on this database.
const notReady = (error: unknown) => ["42703", "PGRST202", "PGRST204"].includes((error as { code?: string })?.code ?? "");
const dbError = (error: unknown) => {
  if (notReady(error)) return NextResponse.json({ missing: true, error: "Najpierw trzeba dodać zmiany w bazie (add-profile-moderation.sql)" }, { status: 503 });
  console.error("[moderation/profiles]", describeDbError(error));
  return NextResponse.json({ error: "Błąd bazy danych" }, { status: 500 });
};

export async function GET(request: Request) {
  const auth = await moderator();
  if (isAuthError(auth)) return auth;
  const params = new URL(request.url).searchParams;
  const id = (params.get("id") ?? "").slice(0, 64);
  const search = (params.get("q") ?? "").trim().slice(0, 40);
  try {
    return NextResponse.json({ profiles: await listProfiles(createServiceClient(), { id, search }) });
  } catch (error) {
    return dbError(error);
  }
}

export async function POST(request: Request) {
  const auth = await moderator();
  if (isAuthError(auth)) return auth;
  const body = await request.json().catch(() => null);
  const unlock = typeof body?.unlock === "string" && body.unlock.length <= 64 ? body.unlock : null;
  const change = unlock ? null : parseProfileModeration(body);
  if (change && "error" in change) return NextResponse.json({ error: change.error }, { status: 400 });
  const userId: string = unlock ?? change!.userId;

  const db = createServiceClient();
  const actorId = getProfileId(auth.user);
  try {
    if (!auth.roles.includes("OWNER") && userId !== actorId && (await isStaffProfile(db, userId))) {
      return NextResponse.json({ error: "Nick i profilowe administratora może zmienić tylko Owner" }, { status: 403 });
    }

    if (!change) {
      const { data, error } = await db.from("profiles")
        .update({ nick_locked_until: null, avatar_locked_until: null, blocked_nicks: [], blocked_avatars: [] })
        .eq("id", userId).select("id");
      if (error) return dbError(error);
      if (!data?.length) return NextResponse.json({ error: "Nie ma takiej osoby" }, { status: 404 });
      await logAdminAction(db, { actorId, action: "profile.unlock", target: userId });
      return NextResponse.json({ ok: true });
    }

    const { data: before, error } = await db.rpc("moderate_profile", {
      p_profile: userId, p_nick: change.nick, p_remove_avatar: change.removeAvatar,
      p_lock_days: change.lockDays, p_reason: change.reason, p_note: change.note,
    });
    if (error?.message === "user_not_found") return NextResponse.json({ error: "Nie ma takiej osoby" }, { status: 404 });
    if (error?.code === "23505") return NextResponse.json({ error: "Ten nick jest już zajęty, wpisz inny" }, { status: 409 });
    if (error) return dbError(error);

    await logAdminAction(db, {
      actorId, action: "profile.moderate", target: userId,
      detail: {
        reason: change.reason, note: change.note, lock_days: change.lockDays, avatar_removed: change.removeAvatar,
        ...(change.nick !== null && { username: [before?.username ?? null, change.nick] }),
      },
    });

    // The change is made; what follows only tidies up, so it never fails it.
    if (change.removeAvatar) {
      const path = uploadedAvatarPath(before?.avatar_url ?? null, userId);
      if (path) {
        const { error: fileError } = await db.storage.from("avatars").remove([path]);
        if (fileError) console.error("[moderation/profiles] file not removed:", fileError.message);
      }
    }
    const { error: reportsError } = await db.from("reports")
      .update({ status: "resolved", closed_at: new Date().toISOString(), closed_by: actorId })
      .eq("target_type", "profile").eq("target_id", userId).eq("status", "open");
    if (reportsError) console.error("[moderation/profiles] reports not closed:", reportsError.message);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return dbError(error);
  }
}
