import { NextResponse } from "next/server";
import { requireAuth, isAuthError, type AuthContext } from "@/lib/auth-helpers";
import { serverError } from "@/lib/api-response";
import { createServiceClient } from "@/lib/supabase-server";

// The games on the signed-in player's account (game_library). The table has
// no browser access: the profile id always comes from the session here.

export const dynamic = "force-dynamic";

const fail = (code: string, status: number) => NextResponse.json({ error: code }, { status });
// Before add-game-library.sql has been run, games install without this step.
const tableMissing = (error: { code?: string }) => error.code === "PGRST205" || error.code === "42P01";

async function player(): Promise<{ profileId: string } | NextResponse> {
  const auth: AuthContext | NextResponse = await requireAuth();
  if (isAuthError(auth)) return auth;
  return auth.profile ? { profileId: auth.profile.id } : fail("no_profile", 409);
}

function parseGameId(raw: unknown): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** { available, gameIds }, the newest first. */
export async function GET() {
  const who = await player();
  if (who instanceof NextResponse) return who;
  const { data, error } = await createServiceClient()
    .from("game_library").select("game_id").eq("profile_id", who.profileId)
    .order("added_at", { ascending: false });
  if (error) {
    if (tableMissing(error)) return NextResponse.json({ available: false, gameIds: [] });
    return serverError("[user/games GET]", error);
  }
  return NextResponse.json({ available: true, gameIds: (data ?? []).map((row: { game_id: number }) => row.game_id) });
}

/** { gameId }: adds a published game. Adding it again changes nothing. */
export async function POST(request: Request) {
  const who = await player();
  if (who instanceof NextResponse) return who;
  const gameId = parseGameId((await request.json().catch(() => null))?.gameId);
  if (!gameId) return fail("bad_game", 400);

  const db = createServiceClient();
  // Unlisted games are reachable by link, so they can be added too.
  const { data: game, error: gameError } = await db
    .from("games").select("id").eq("id", gameId)
    .eq("status", "published").in("visibility", ["public", "unlisted"]).maybeSingle();
  if (gameError) return serverError("[user/games POST] game", gameError);
  if (!game) return fail("not_found", 404);

  const { error } = await db.from("game_library")
    .upsert({ profile_id: who.profileId, game_id: gameId }, { onConflict: "profile_id,game_id", ignoreDuplicates: true });
  if (error) return tableMissing(error) ? fail("unavailable", 503) : serverError("[user/games POST]", error);
  return NextResponse.json({ added: true });
}

/** ?gameId=: takes the game off the account. Installed files stay. */
export async function DELETE(request: Request) {
  const who = await player();
  if (who instanceof NextResponse) return who;
  const gameId = parseGameId(new URL(request.url).searchParams.get("gameId"));
  if (!gameId) return fail("bad_game", 400);
  const { error } = await createServiceClient()
    .from("game_library").delete().eq("profile_id", who.profileId).eq("game_id", gameId);
  if (error) return tableMissing(error) ? fail("unavailable", 503) : serverError("[user/games DELETE]", error);
  return NextResponse.json({ removed: true });
}
