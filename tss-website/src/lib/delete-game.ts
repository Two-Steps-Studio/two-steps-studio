import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Deletes a game together with its page. The islands list `projects`, not
 * `games`, so deleting only the game left its page on the site.
 * The page goes first: if the second step fails, the game is still in the
 * panel and can be deleted again. A page stays when another game uses it or
 * when it belongs to a user (created_by).
 * `db` is the service client: TSS pages have no owner RLS would let through.
 */
export async function deleteGame(db: SupabaseClient, id: number): Promise<"deleted" | "missing"> {
  const { data: game, error } = await db.from("games").select("project_id").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!game) return "missing";

  if (game.project_id) {
    const { data: others, error: othersError } = await db
      .from("games").select("id").eq("project_id", game.project_id).neq("id", id).limit(1);
    if (othersError) throw othersError;
    if (!others.length) {
      const { error: pageError } = await db
        .from("projects").delete().eq("id", game.project_id).is("created_by", null);
      if (pageError) throw pageError;
    }
  }

  const { error: gameError } = await db.from("games").delete().eq("id", id);
  if (gameError) throw gameError;
  return "deleted";
}
