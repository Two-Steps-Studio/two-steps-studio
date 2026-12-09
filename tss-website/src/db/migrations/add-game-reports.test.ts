// add-game-reports.sql on PGlite: who may file a report from the site, the
// hourly limit, who reads and triages, and that only status is editable.
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { STUBS } from "./test-db";
import { beforeAll, describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(path.join(__dirname, f), "utf8");
const USERS = {
  player: { uuid: "00000000-0000-0000-0000-00000000000a", discord: "111" },
  owner: { uuid: "00000000-0000-0000-0000-00000000000b", discord: "222" },
  other: { uuid: "00000000-0000-0000-0000-00000000000c", discord: "333" },
};
type Who = keyof typeof USERS;
let db: PGlite;
let game: string;
let music: string;

async function as<T>(who: Who, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [USERS[who].uuid]);
    await tx.exec("SET LOCAL ROLE authenticated");
    return tx.query<T>(sql, params);
  });
}

const report = (who: Who, over: Record<string, unknown> = {}) => {
  const row = { project_id: game, reporter_id: USERS[who].discord, kind: "bug",
    body: "Gra wywala się po starcie", source: "web", ...over };
  const cols = Object.keys(row);
  return as<{ id: string }>(who,
    `INSERT INTO public.game_reports (${cols.join(", ")}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(", ")}) RETURNING id`,
    Object.values(row));
};

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  await db.query("INSERT INTO public.profiles (id) VALUES ('111'), ('222'), ('333')");
  for (const u of Object.values(USERS)) {
    await db.query("INSERT INTO auth.identities (user_id, provider, provider_id) VALUES ($1, 'discord', $2)", [u.uuid, u.discord]);
  }
  await db.exec(read("add-projects.sql"));
  await db.exec(read("add-game-reports.sql"));
  await db.exec(read("add-game-reports.sql"));
  const p = await db.query<{ id: string; island: string }>(
    `INSERT INTO public.projects (slug, island, relation, title_pl) VALUES
     ('gra', 'games', 'original', 'Gra'), ('album', 'records', 'original', 'Album') RETURNING id, island`);
  game = p.rows.find((r) => r.island === "games")!.id;
  music = p.rows.find((r) => r.island === "records")!.id;
  await db.query("INSERT INTO public.project_members (project_id, profile_id, role, status) VALUES ($1, '222', 'owner', 'active')", [game]);
}, 60_000);

describe("game_reports", () => {
  it("a player files a web report for a game, as themselves only", async () => {
    await report("player");
    await expect(report("player", { reporter_id: "333" })).rejects.toThrow(/row-level security/);
    await expect(report("player", { source: "discord" })).rejects.toThrow(/row-level security/);
    await expect(report("player", { project_id: music })).rejects.toThrow(/row-level security/);
    await expect(report("player", { discord_id: "111" })).rejects.toThrow(/permission denied/);
    await expect(report("player", { screenshot_url: "https://x.pl/a.png" })).rejects.toThrow(/permission denied/);
    await expect(report("player", { body: "za krótko" })).rejects.toThrow(/check constraint/);
  });

  it("the bot (service role) writes Discord reports without the limit", async () => {
    for (let i = 0; i < 6; i++) {
      await db.query(`INSERT INTO public.game_reports (project_id, discord_id, kind, body, platform, source)
        VALUES ($1, '999', 'feedback', 'Fajna gra, więcej map', 'pc', 'discord')`, [game]);
    }
  });

  it("allows 5 web reports per person per hour", async () => {
    for (let i = 0; i < 4; i++) await report("player");
    await expect(report("player")).rejects.toThrow(/Rate limit/);
    await report("other");
  });

  it("reporters read their own; project owners read all of their game", async () => {
    const mine = await as<{ reporter_id: string }>("player", "SELECT reporter_id FROM public.game_reports");
    expect(mine.rows.length).toBe(5);
    expect(mine.rows.every((r) => r.reporter_id === "111")).toBe(true);
    const owner = await as<{ n: number }>("owner", "SELECT count(*)::int AS n FROM public.game_reports");
    expect(owner.rows[0].n).toBe(12);
  });

  it("only owners/editors change status, and nothing else", async () => {
    const changed = await as<{ id: string; updated_at: string; created_at: string }>("owner",
      "UPDATE public.game_reports SET status = 'confirmed' WHERE reporter_id = '333' RETURNING id, updated_at, created_at");
    expect(changed.rows.length).toBe(1);
    const none = await as("player", "UPDATE public.game_reports SET status = 'fixed' RETURNING id");
    expect(none.rows.length).toBe(0);
    await expect(as("owner", "UPDATE public.game_reports SET body = 'Zmieniona treść zgłoszenia'")).rejects.toThrow(/permission denied/);
    await expect(as("owner", "UPDATE public.game_reports SET status = 'wontfix'")).rejects.toThrow(/check constraint/);
  });

  it("is not readable by guests", async () => {
    await expect(db.transaction(async (tx) => {
      await tx.exec("SET LOCAL ROLE anon");
      return tx.query("SELECT 1 FROM public.game_reports");
    })).rejects.toThrow(/permission denied/);
  });
});
