import { describe, expect, it } from "vitest";
import { deleteGame } from "./delete-game";
import { fakeDb, type Row } from "./fake-postgrest";

const tables = () => ({
  games: [{ id: 8, project_id: "p8" }, { id: 10, project_id: "p10" }, { id: 11, project_id: null }] as Row[],
  projects: [{ id: "p8", created_by: null }, { id: "p10", created_by: null }] as Row[],
});
const ids = (rows: Row[]) => rows.map((r) => r.id);

describe("deleteGame", () => {
  it("removes the game and its page, and leaves the other game alone", async () => {
    const t = tables();
    expect(await deleteGame(fakeDb(t), 10)).toBe("deleted");
    expect(ids(t.games)).toEqual([8, 11]);
    expect(ids(t.projects)).toEqual(["p8"]);
  });

  it("keeps a page another game still uses", async () => {
    const t = tables();
    t.games.push({ id: 12, project_id: "p10" });
    await deleteGame(fakeDb(t), 10);
    expect(ids(t.projects)).toEqual(["p8", "p10"]);
    expect(ids(t.games)).toEqual([8, 11, 12]);
  });

  it("keeps a page that belongs to a user", async () => {
    const t = tables();
    t.projects[1].created_by = "111";
    await deleteGame(fakeDb(t), 10);
    expect(ids(t.projects)).toEqual(["p8", "p10"]);
    expect(ids(t.games)).toEqual([8, 11]);
  });

  it("deletes a game without a page and reports a missing one", async () => {
    const t = tables();
    expect(await deleteGame(fakeDb(t), 11)).toBe("deleted");
    expect(await deleteGame(fakeDb(t), 99)).toBe("missing");
    expect(ids(t.projects)).toEqual(["p8", "p10"]);
  });

  it("keeps the game in the panel when its page could not be deleted", async () => {
    const t = tables();
    await expect(deleteGame(fakeDb(t, "DELETE projects"), 10)).rejects.toMatchObject({ message: "down" });
    expect(ids(t.games)).toEqual([8, 10, 11]);
  });
});
