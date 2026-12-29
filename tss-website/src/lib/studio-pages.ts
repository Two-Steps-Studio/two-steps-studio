import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { syncGamePage, type GameRow } from "./game-page";
import {
  ISLANDS, PROJECT_STATUSES, PROJECT_VISIBILITIES, isProjectSlug,
  type Island, type Project, type ProjectStatus, type ProjectVisibility,
} from "./projects";

// /admin/pages: the studio's own project pages (`projects` rows without
// created_by). No member owns them, so RLS lets nobody edit them and the
// panel goes through the service role. People's pages are never touched here.

/** A page as the panel lists it. gameId: its text comes from that game. */
export interface StudioPage {
  id: string;
  slug: string;
  island: Island;
  status: ProjectStatus;
  visibility: ProjectVisibility;
  title_pl: string;
  summary_pl: string | null;
  gameId: number | null;
}

const LIST_COLUMNS = "id, slug, island, status, visibility, title_pl, summary_pl";

const text = (max: number) => z.string().trim().max(max).nullish().transform((v) => v || null);
const texts = {
  title_pl: z.string().trim().min(1).max(120),
  title_en: text(120),
  summary_pl: text(300),
  summary_en: text(300),
  body_pl: text(20_000),
  body_en: text(20_000),
};
export const studioPageSchema = z.object({
  ...texts,
  slug: z.string().refine(isProjectSlug),
  island: z.enum(ISLANDS),
  status: z.enum(PROJECT_STATUSES),
  visibility: z.enum(PROJECT_VISIBILITIES),
  cover_url: text(500).refine((v) => v === null || v.startsWith("https://")),
  // Left out by the form while the column doesn't exist (add-content-columns.sql).
  github_repo: z.string().trim().max(141).nullable().optional(),
});
export type StudioPageInput = z.infer<typeof studioPageSchema>;

/** What a visitor would notice is wrong with the page. */
export function pageIssues(page: Pick<StudioPage, "island" | "summary_pl" | "gameId">): string[] {
  const summary = page.summary_pl?.trim().length ?? 0;
  return [
    page.island === "games" && page.gameId === null && "nie ma gry w katalogu",
    summary === 0 ? "brak krótkiego opisu" : summary < 20 && "bardzo krótki opis",
  ].filter((x): x is string => !!x);
}

async function gameOf(db: SupabaseClient, pageId: string): Promise<number | null> {
  const { data, error } = await db.from("games").select("id").eq("project_id", pageId).order("id").limit(1);
  if (error) throw error;
  return data[0]?.id ?? null;
}

export async function listStudioPages(db: SupabaseClient): Promise<StudioPage[]> {
  const [pages, games] = await Promise.all([
    db.from("projects").select(LIST_COLUMNS).is("created_by", null).order("island").order("title_pl"),
    db.from("games").select("id, project_id"),
  ]);
  if (pages.error) throw pages.error;
  if (games.error) throw games.error;
  const gameByPage = new Map(games.data.map((g) => [g.project_id as string | null, g.id as number]));
  return pages.data.map((p) => ({ ...p, gameId: gameByPage.get(p.id) ?? null })) as StudioPage[];
}

/** The whole page for the form, and what deleting it would take along. */
export async function getStudioPage(db: SupabaseClient, id: string) {
  // * so a missing github_repo column is simply left out.
  const { data, error } = await db.from("projects").select("*").eq("id", id).is("created_by", null).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const count = (table: string) => db.from(table).select("id", { count: "exact", head: true }).eq("project_id", id);
  const [gameId, posts, reports] = await Promise.all([gameOf(db, id), count("posts"), count("game_reports")]);
  return {
    page: data as Project & { visibility: ProjectVisibility; github_repo?: string | null },
    gameId, posts: posts.count ?? 0, reports: reports.count ?? 0,
  };
}

const one = (rows: unknown[] | null, gameId: number | null) =>
  rows?.length ? ({ ...(rows[0] as object), gameId } as StudioPage) : null;

/**
 * Saves the page. When it belongs to a game, the Polish text is saved in the
 * game and copied to the page from there, because the next save in the
 * catalogue would otherwise bring the old text back. Its state and cover are
 * set in the catalogue. Returns null when there is no such studio page.
 */
export async function saveStudioPage(db: SupabaseClient, id: string, input: StudioPageInput): Promise<StudioPage | null> {
  const found = await db.from("projects").select("id").eq("id", id).is("created_by", null).maybeSingle();
  if (found.error) throw found.error;
  if (!found.data) return null;

  const gameId = await gameOf(db, id);
  let fields: Partial<StudioPageInput> = input;
  if (gameId !== null) {
    const { data: game, error } = await db.from("games")
      .update({ title: input.title_pl, short_description: input.summary_pl, full_description: input.body_pl })
      .eq("id", gameId).select("*").single();
    if (error) throw error;
    await syncGamePage(db, game as GameRow);
    fields = { title_en: input.title_en, summary_en: input.summary_en, body_en: input.body_en };
    if (input.github_repo !== undefined) fields.github_repo = input.github_repo;
  }
  const { data, error } = await db.from("projects").update(fields).eq("id", id).is("created_by", null).select(LIST_COLUMNS);
  if (error) throw error;
  return one(data, gameId);
}

export async function createStudioPage(db: SupabaseClient, input: StudioPageInput): Promise<StudioPage> {
  const { data, error } = await db.from("projects").insert({ ...input, relation: "original" }).select(LIST_COLUMNS);
  if (error) throw error;
  return one(data, null)!;
}

/** Shows or hides a page without a game; a game's page follows the game. */
export async function setPageVisibility(db: SupabaseClient, id: string, visibility: ProjectVisibility): Promise<StudioPage | "game" | null> {
  if ((await gameOf(db, id)) !== null) return "game";
  const { data, error } = await db.from("projects").update({ visibility }).eq("id", id).is("created_by", null).select(LIST_COLUMNS);
  if (error) throw error;
  return one(data, null);
}

/** Deletes a page no game uses. Its posts and player reports go with it. */
export async function deleteStudioPage(db: SupabaseClient, id: string): Promise<{ title: string; slug: string } | "game" | null> {
  if ((await gameOf(db, id)) !== null) return "game";
  const { data, error } = await db.from("projects").delete().eq("id", id).is("created_by", null).select("title_pl, slug");
  if (error) throw error;
  return data.length ? { title: data[0].title_pl, slug: data[0].slug } : null;
}
