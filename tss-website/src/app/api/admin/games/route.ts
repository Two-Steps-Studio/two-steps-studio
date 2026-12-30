import { NextResponse } from "next/server";
import { serverError } from "@/lib/api-response";
import { isAuthError, requireAdmin, requireAuth } from "@/lib/auth-helpers";
import type { AdminGame } from "@/lib/game-availability";
import { createServiceClient } from "@/lib/supabase-server";
import type { GameRelease } from "@/types/game-distribution";

type GameRow = Omit<AdminGame, "slug" | "current" | "versions"> & { project_id: string | null };
type ReleaseRow = Pick<GameRelease, "game_id" | "version" | "executable_path" | "is_current" | "status" | "published_at">;

// GET /api/admin/games: every game with the version players get, for /admin/games.
export async function GET() {
  const auth = await requireAuth();
  if (isAuthError(auth)) return auth;
  const adminCheck = requireAdmin(auth);
  if (adminCheck) return adminCheck;

  // Service role: drafts and private games are hidden from the visitor's client.
  const db = createServiceClient();
  const [games, releases, pages] = await Promise.all([
    db.from("games").select("id, title, thumbnail_url, status, visibility, project_id").order("created_at", { ascending: false }).limit(200),
    db.from("game_releases").select("game_id, version, executable_path, is_current, status, published_at").eq("platform", "windows"),
    db.from("projects").select("id, slug").eq("island", "games"),
  ]);
  const error = games.error ?? releases.error ?? pages.error;
  if (error) return serverError("[API] Admin games GET error:", error);

  const slugs = new Map((pages.data ?? []).map((p) => [p.id, p.slug]));
  const data = (games.data as GameRow[]).map(({ project_id, ...game }): AdminGame => {
    const own = (releases.data as ReleaseRow[]).filter((r) => r.game_id === game.id);
    const current = own.find((r) => r.is_current && r.status === "published");
    return {
      ...game,
      slug: (project_id && slugs.get(project_id)) || null,
      current: current ? { version: current.version, executable_path: current.executable_path } : null,
      versions: own.filter((r) => r.published_at).map((r) => r.version),
    };
  });
  return NextResponse.json({ success: true, data });
}
