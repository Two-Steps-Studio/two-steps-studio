import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { deleteGame } from "./delete-game";

type Row = Record<string, unknown>;

/** The real client over an in-memory PostgREST: eq / neq / is.null filters only. */
function fakeDb(tables: Record<string, Row[]>, failDelete?: string) {
  const fetchFake = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const table = url.pathname.split("/").pop()!;
    const matches = (row: Row) =>
      [...url.searchParams].every(([column, filter]) => {
        if (column === "select" || column === "limit") return true;
        const [op, value] = [filter.slice(0, filter.indexOf(".")), filter.slice(filter.indexOf(".") + 1)];
        if (op === "eq") return String(row[column]) === value;
        if (op === "neq") return String(row[column]) !== value;
        if (op === "is" && value === "null") return row[column] === null;
        throw new Error(`unexpected filter ${column}=${filter}`);
      });
    if (init?.method === "DELETE") {
      if (table === failDelete) return Response.json({ message: "down" }, { status: 400 });
      tables[table] = tables[table].filter((row) => !matches(row));
      return new Response(null, { status: 204 });
    }
    return Response.json(tables[table].filter(matches));
  };
  return createClient("http://db.test", "key", { global: { fetch: fetchFake as typeof fetch } });
}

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
    await expect(deleteGame(fakeDb(t, "projects"), 10)).rejects.toMatchObject({ message: "down" });
    expect(ids(t.games)).toEqual([8, 10, 11]);
  });
});
