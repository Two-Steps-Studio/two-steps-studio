import type { SupabaseClient } from "@supabase/supabase-js";
import type { Game } from "@/types/games-records";
import { slugify, type ProjectStatus, type ProjectVisibility } from "./projects";

/** A `games` row with the page it belongs to. */
export type GameRow = Game & { id: number; project_id: string | null };

const PAGE_STATUS: Record<Game["status"], ProjectStatus> = {
  published: "released",
  coming_soon: "development",
  draft: "development",
  archived: "archived",
};

/** Cut by characters, not UTF-16 units: half an emoji is not valid text. */
const cut = (text: string | null | undefined, max: number) =>
  [...(text ?? "").trim()].slice(0, max).join("") || null;

/** What the game's page shows, same rules as the backfill in add-projects.sql. */
export function gamePageFields(game: GameRow) {
  const visibility: ProjectVisibility = game.status === "draft" ? "private" : game.visibility;
  return {
    title_pl: cut(game.title, 120) ?? `Gra ${game.id}`,
    summary_pl: cut(game.short_description, 300),
    body_pl: cut(game.full_description, 20_000),
    cover_url: [game.banner_url, game.thumbnail_url].find((url) => url?.startsWith("https://")) ?? null,
    status: PAGE_STATUS[game.status],
    visibility,
    featured: game.featured ?? false,
  };
}

/**
 * Brings the game's page (its `projects` row) in line with the game saved in
 * the panel. A game without a page gets one once it stops being a draft. The
 * address never changes after that, so links keep working, and a page that
 * belongs to a user (created_by) is left alone.
 * `db` is the service client: TSS pages have no owner RLS would let through.
 */
export async function syncGamePage(db: SupabaseClient, game: GameRow): Promise<void> {
  const fields = gamePageFields(game);
  if (game.project_id) {
    const { error } = await db.from("projects").update(fields).eq("id", game.project_id).is("created_by", null);
    if (error) throw error;
    return;
  }
  if (game.status === "draft") return;

  const base = slugify(game.title);
  const withId = `${base.slice(0, 60).replace(/-+$/, "") || "game"}-${game.id}`;
  const insert = (slug: string) =>
    db.from("projects").insert({ ...fields, slug, island: "games", relation: "original" }).select("id").single();
  let page = await insert(base || withId);
  if (page.error?.code === "23505") page = await insert(withId);
  if (page.error) throw page.error;

  // Two saves at once: only the first page is linked, the other one goes.
  const { data: linked, error } = await db
    .from("games").update({ project_id: page.data.id }).eq("id", game.id).is("project_id", null).select("id");
  if (error || !linked.length) await db.from("projects").delete().eq("id", page.data.id);
  if (error) throw error;
}
