import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { STUBS } from "@/db/migrations/test-db";
import { fakeDb, type Row } from "./fake-postgrest";
import { gamePageFields, syncGamePage, type GameRow } from "./game-page";

const game = (over: Partial<GameRow> = {}): GameRow => ({
  id: 8, project_id: null, title: "Code Corner", category: "indie",
  short_description: "Nowy opis", status: "published", visibility: "public", ...over,
});
const setup = (g: GameRow, projects: Row[] = []) => ({ games: [{ ...g }] as Row[], projects });

describe("syncGamePage", () => {
  it("gives a new game a page and links it", async () => {
    const t = setup(game());
    await syncGamePage(fakeDb(t), game());
    expect(t.projects).toHaveLength(1);
    expect(t.projects[0]).toMatchObject({
      slug: "code-corner", island: "games", relation: "original", status: "released",
      visibility: "public", title_pl: "Code Corner", summary_pl: "Nowy opis",
    });
    expect(t.games[0].project_id).toBe(t.projects[0].id);
  });

  it("adds the game's id when the address is taken or empty", async () => {
    const taken = setup(game(), [{ id: "x", slug: "code-corner" }]);
    await syncGamePage(fakeDb(taken), game());
    expect(taken.projects[1].slug).toBe("code-corner-8");
    const empty = setup(game({ title: "!!!" }));
    await syncGamePage(fakeDb(empty), game({ title: "!!!" }));
    expect(empty.projects[0].slug).toBe("game-8");
  });

  it("makes no page for a draft", async () => {
    const t = setup(game({ status: "draft" }));
    await syncGamePage(fakeDb(t), game({ status: "draft" }));
    expect(t.projects).toEqual([]);
  });

  it("updates the page, but not its address or English text", async () => {
    const g = game({ project_id: "p8", title: "Code Corner 2" });
    const t = setup(g, [{ id: "p8", slug: "code-corner-8", created_by: null, summary_pl: "Gra idke", title_en: "EN" }]);
    await syncGamePage(fakeDb(t), g);
    expect(t.projects).toHaveLength(1);
    expect(t.projects[0]).toMatchObject({ slug: "code-corner-8", title_pl: "Code Corner 2", summary_pl: "Nowy opis", title_en: "EN" });
  });

  it("leaves a user's page alone", async () => {
    const g = game({ project_id: "p8" });
    const t = setup(g, [{ id: "p8", slug: "a", created_by: "111", summary_pl: "Moje" }]);
    await syncGamePage(fakeDb(t), g);
    expect(t.projects[0].summary_pl).toBe("Moje");
  });

  it("leaves no stray page when linking fails or another save was first", async () => {
    const failed = setup(game());
    await expect(syncGamePage(fakeDb(failed, "PATCH games"), game())).rejects.toMatchObject({ message: "down" });
    expect(failed.projects).toEqual([]);
    const raced = setup(game({ project_id: "first" }), [{ id: "first", slug: "code-corner" }]);
    await syncGamePage(fakeDb(raced), game());
    expect(raced.projects.map((p) => p.id)).toEqual(["first"]);
  });
});

it("gamePageFields fits the real table, whatever the panel accepts", async () => {
  const db = new PGlite();
  await db.exec(STUBS);
  await db.exec(readFileSync(path.join(process.cwd(), "src/db/migrations/add-projects.sql"), "utf8"));
  const long = game({
    title: "🎮".repeat(150), short_description: "🎮".repeat(400), full_description: "x".repeat(30_000),
    banner_url: "http://insecure.example/x.png", thumbnail_url: "https://cdn.example/t.png",
  });
  const cases = [long, game({ short_description: "", visibility: "unlisted", status: "archived" }), game({ status: "coming_soon" }), game({ status: "draft" })];
  for (const [i, g] of cases.entries()) {
    const f = gamePageFields(g);
    const keys = Object.keys(f);
    await db.query(
      `INSERT INTO public.projects (slug, island, ${keys.join(", ")}) VALUES ('g-${i}', 'games', ${keys.map((_, n) => `$${n + 1}`).join(", ")})`,
      Object.values(f)
    );
  }
  const { rows } = await db.query<Row>("SELECT status, visibility, cover_url, summary_pl FROM public.projects ORDER BY slug");
  expect(rows.map((r) => [r.status, r.visibility])).toEqual([
    ["released", "public"], ["archived", "unlisted"], ["development", "public"], ["development", "private"],
  ]);
  expect(rows[0].cover_url).toBe("https://cdn.example/t.png");
  expect(rows[1].summary_pl).toBeNull();
}, 60_000);
