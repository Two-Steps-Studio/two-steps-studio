// add-team-hub.sql on PGlite: only members see a team, its people and
// meetings; members plan meetings as themselves; the author or a lead edits.
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { STUBS } from "./test-db";
import { beforeAll, describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(path.join(__dirname, f), "utf8");
const USERS = {
  lead: { uuid: "00000000-0000-0000-0000-00000000000a", discord: "111" },
  member: { uuid: "00000000-0000-0000-0000-00000000000b", discord: "222" },
  outsider: { uuid: "00000000-0000-0000-0000-00000000000c", discord: "333" },
};
type Who = keyof typeof USERS;
let db: PGlite;
let games: string;
let zeano: string;

async function as<T>(who: Who, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [USERS[who].uuid]);
    await tx.exec("SET LOCAL ROLE authenticated");
    return tx.query<T>(sql, params);
  });
}

const plan = (who: Who, team: string, createdBy = USERS[who].discord) =>
  as<{ id: string }>(who,
    `INSERT INTO public.team_meetings (team_id, created_by, title, starts_at)
     VALUES ($1, $2, 'Planowanie sprintu', now() + interval '1 day') RETURNING id`,
    [team, createdBy]);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  await db.query("INSERT INTO public.profiles (id) VALUES ('111'), ('222'), ('333')");
  for (const u of Object.values(USERS)) {
    await db.query("INSERT INTO auth.identities (user_id, provider, provider_id) VALUES ($1, 'discord', $2)", [u.uuid, u.discord]);
  }
  await db.exec(read("add-team-hub.sql"));
  await db.exec(read("add-team-hub.sql"));
  const t = await db.query<{ id: string; slug: string }>("SELECT id, slug FROM public.teams");
  games = t.rows.find((r) => r.slug === "games")!.id;
  zeano = t.rows.find((r) => r.slug === "zeano")!.id;
  await db.query(`INSERT INTO public.team_members (team_id, profile_id, role) VALUES
    ($1, '111', 'lead'), ($1, '222', 'member')`, [games]);
}, 60_000);

describe("team hub", () => {
  it("seeds the five departments and two companies once", async () => {
    const { rows } = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM public.teams");
    expect(rows[0].n).toBe(7);
  });

  it("shows a team, its people and meetings to its members only", async () => {
    await plan("member", games);
    const teams = await as<{ slug: string }>("member", "SELECT slug FROM public.teams");
    expect(teams.rows.map((r) => r.slug)).toEqual(["games"]);
    expect((await as("member", "SELECT * FROM public.team_members")).rows).toHaveLength(2);
    for (const table of ["teams", "team_members", "team_meetings"]) {
      expect((await as("outsider", `SELECT * FROM public.${table}`)).rows).toHaveLength(0);
    }
  });

  it("lets nobody add members or change a team from the browser", async () => {
    await expect(as("lead", "INSERT INTO public.team_members (team_id, profile_id) VALUES ($1, '333')", [games]))
      .rejects.toThrow(/permission denied/);
    await expect(as("lead", "UPDATE public.teams SET name = 'X' WHERE id = $1", [games]))
      .rejects.toThrow(/permission denied/);
  });

  it("members plan meetings as themselves, in their own teams", async () => {
    await expect(plan("member", games, "111")).rejects.toThrow(/row-level security/);
    await expect(plan("member", zeano)).rejects.toThrow(/row-level security/);
    await expect(plan("outsider", games)).rejects.toThrow(/row-level security/);
  });

  it("the author or a lead edits and removes a meeting, another member cannot", async () => {
    const { rows } = await plan("lead", games);
    const id = rows[0].id;
    const byMember = await as("member", "UPDATE public.team_meetings SET title = 'Zmiana' WHERE id = $1 RETURNING id", [id]);
    expect(byMember.rows).toHaveLength(0);
    const mine = (await plan("member", games)).rows[0].id;
    const byLead = await as("lead", "DELETE FROM public.team_meetings WHERE id = $1 RETURNING id", [mine]);
    expect(byLead.rows).toHaveLength(1);
    await expect(as("lead", "UPDATE public.team_meetings SET created_by = '333' WHERE id = $1", [id]))
      .rejects.toThrow(/permission denied/);
  });
});
