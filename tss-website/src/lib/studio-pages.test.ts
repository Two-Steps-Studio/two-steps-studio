import { beforeEach, describe, expect, it } from "vitest";
import { fakeDb, type Row } from "./fake-postgrest";
import {
  createStudioPage, deleteStudioPage, listStudioPages, pageIssues, saveStudioPage, setPageVisibility, studioPageSchema,
} from "./studio-pages";

let t: Record<string, Row[]>;
const page = (id: string) => t.projects.find((p) => p.id === id)!;
const input = (over: object = {}) => studioPageSchema.parse({
  title_pl: "Nowy tytuł", summary_pl: "Nowy opis", body_pl: "", title_en: "New title", slug: "nowy-adres",
  island: "games", status: "archived", visibility: "private", cover_url: "", ...over,
});

beforeEach(() => {
  t = {
    games: [{ id: 8, project_id: "game", title: "Gra", short_description: "Gra idke", full_description: "x", status: "published", visibility: "public", featured: true }],
    projects: [
      { id: "game", slug: "code-corner-8", island: "games", visibility: "public", created_by: null },
      { id: "orphan", slug: "code-corner-10", island: "games", visibility: "public", title_pl: "Code Corner", created_by: null },
      { id: "theirs", slug: "noc", island: "games", visibility: "public", created_by: "222" },
    ],
  };
});

describe("studio pages", () => {
  it("lists the studio's pages with their game, never a person's", async () => {
    expect((await listStudioPages(fakeDb(t))).map((p) => [p.id, p.gameId])).toEqual([["game", 8], ["orphan", null]]);
  });

  it("saves a game's text in the game, so the catalogue cannot bring the old one back", async () => {
    await saveStudioPage(fakeDb(t), "game", input());
    expect(t.games[0]).toMatchObject({ title: "Nowy tytuł", short_description: "Nowy opis", full_description: null });
    // Address, state and visibility stay the game's.
    expect(page("game")).toMatchObject({ title_pl: "Nowy tytuł", title_en: "New title", slug: "code-corner-8", status: "released", visibility: "public" });
  });

  it("saves every field of a page without a game", async () => {
    await saveStudioPage(fakeDb(t), "orphan", input());
    expect(page("orphan")).toMatchObject({ slug: "nowy-adres", status: "archived", visibility: "private" });
  });

  it("deletes and hides only pages without a game", async () => {
    const db = fakeDb(t);
    expect(await setPageVisibility(db, "game", "private")).toBe("game");
    expect(await deleteStudioPage(db, "game")).toBe("game");
    expect(await setPageVisibility(db, "orphan", "private")).toMatchObject({ visibility: "private" });
    expect(await deleteStudioPage(db, "orphan")).toEqual({ title: "Code Corner", slug: "code-corner-10" });
    expect(t.projects.map((p) => p.id)).toEqual(["game", "theirs"]);
  });

  it("never touches a person's page", async () => {
    const db = fakeDb(t);
    expect(await saveStudioPage(db, "theirs", input())).toBeNull();
    expect(await setPageVisibility(db, "theirs", "private")).toBeNull();
    expect(await deleteStudioPage(db, "theirs")).toBeNull();
    expect(page("theirs")).toEqual({ id: "theirs", slug: "noc", island: "games", visibility: "public", created_by: "222" });
  });

  it("adds a page as the studio's own", async () => {
    await createStudioPage(fakeDb(t), input({ island: "records" }));
    expect(t.projects.at(-1)).toMatchObject({ relation: "original", created_by: null, island: "records" });
  });
});

it("refuses a reserved address and a cover that is not https", () => {
  expect(() => input({ slug: "shop" })).toThrow();
  expect(() => input({ cover_url: "javascript:alert(1)" })).toThrow();
});

it("names what a visitor would notice", () => {
  expect(pageIssues({ island: "games", gameId: null, summary_pl: "Gra idke" })).toEqual(["nie ma gry w katalogu", "bardzo krótki opis"]);
  expect(pageIssues({ island: "records", gameId: null, summary_pl: null })).toEqual(["brak krótkiego opisu"]);
  expect(pageIssues({ island: "games", gameId: 8, summary_pl: "Gra o budowaniu mostów między wyspami." })).toEqual([]);
});
