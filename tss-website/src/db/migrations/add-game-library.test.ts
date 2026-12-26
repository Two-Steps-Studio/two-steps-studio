// add-game-library.sql on PGlite: a game is on an account once, goes away
// with the account or the game, and browser roles can't read or write it.
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, expect, it } from "vitest";
import { STUBS } from "./test-db";

const sql = readFileSync(path.join(__dirname, "add-game-library.sql"), "utf8");
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  await db.exec("INSERT INTO public.profiles (id) VALUES ('111'), ('222'); INSERT INTO public.games (title) VALUES ('A'), ('B')");
  await db.exec(sql);
  await db.exec(sql);
}, 60_000);

const asRole = (role: string, query: string) =>
  db.transaction(async (tx) => {
    await tx.exec(`SET LOCAL ROLE ${role}`);
    return (await tx.query(query)).rows;
  });

it("the server adds a game once and reads it back", async () => {
  const add = "INSERT INTO public.game_library (profile_id, game_id) VALUES ('111', 1) ON CONFLICT DO NOTHING";
  await asRole("service_role", add);
  await asRole("service_role", add);
  expect(await asRole("service_role", "SELECT profile_id, game_id FROM public.game_library")).toEqual([{ profile_id: "111", game_id: 1 }]);
});

it.each(["anon", "authenticated"])("%s can neither read nor write it", async (role) => {
  await expect(asRole(role, "SELECT * FROM public.game_library")).rejects.toThrow(/permission denied/);
  await expect(asRole(role, "INSERT INTO public.game_library (profile_id, game_id) VALUES ('222', 2)")).rejects.toThrow(/permission denied/);
});

it("goes away with the account and with the game", async () => {
  await db.exec("INSERT INTO public.game_library (profile_id, game_id) VALUES ('222', 1), ('222', 2)");
  await db.exec("DELETE FROM public.games WHERE id = 2");
  await db.exec("DELETE FROM public.profiles WHERE id = '111'");
  expect((await db.query("SELECT profile_id, game_id FROM public.game_library")).rows).toEqual([{ profile_id: "222", game_id: 1 }]);
});
