// add-studio-status.sql on PGlite: runs twice, knows only the watched
// services, and stays away from signed-in users.
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { STUBS } from "./test-db";
import { beforeAll, describe, expect, it } from "vitest";

const sql = readFileSync(path.join(__dirname, "add-studio-status.sql"), "utf8");
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  await db.exec(sql);
  await db.exec(sql);
}, 60_000);

describe("add-studio-status.sql", () => {
  it("keeps one row per watched service", async () => {
    await db.exec("INSERT INTO public.studio_status (key, ok, detail, since) VALUES ('zeano', true, '120 ms', now())");
    await db.exec("INSERT INTO public.studio_status (key, ok, since) VALUES ('zeano', false, now()) ON CONFLICT (key) DO UPDATE SET ok = EXCLUDED.ok");
    expect((await db.query<{ ok: boolean }>("SELECT ok FROM public.studio_status")).rows).toEqual([{ ok: false }]);
    await expect(db.exec("INSERT INTO public.studio_status (key, ok, since) VALUES ('nas', true, now())")).rejects.toThrow(/check/);
  });

  it("is not readable by signed-in users", async () => {
    await expect(db.exec("SET ROLE authenticated; SELECT * FROM public.studio_status")).rejects.toThrow(/permission denied/);
    await db.exec("RESET ROLE");
  });
});
