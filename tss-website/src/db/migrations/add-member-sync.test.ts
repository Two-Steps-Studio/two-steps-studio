// add-member-sync.sql on PGlite: runs twice, one Discord role per place,
// a mapping points at a team or a site role (never both), browser roles
// can't see it, and the bot queue accepts the two new command types.
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { STUBS } from "./test-db";
import { beforeAll, describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(path.join(__dirname, f), "utf8");
const botCommands = readFileSync(path.join(__dirname, "../../../../tss-dc-bot/db/bot_commands_schema.sql"), "utf8");

let db: PGlite;
let games: string;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  await db.exec(botCommands);
  await db.exec(read("add-team-hub.sql"));
  await db.exec(read("add-admin-tools.sql"));
  await db.exec(read("add-member-sync.sql"));
  await db.exec(read("add-member-sync.sql"));
  games = (await db.query<{ id: string }>("SELECT id FROM public.teams WHERE slug = 'games'")).rows[0].id;
}, 60_000);

describe("add-member-sync.sql", () => {
  it("maps a Discord role to a team or to a site role", async () => {
    await db.query("INSERT INTO public.role_mappings (discord_role_id, team_id, team_role) VALUES ('100000000000000001', $1, 'member')", [games]);
    await db.query("INSERT INTO public.role_mappings (discord_role_id, team_id, team_role) VALUES ('100000000000000002', $1, 'lead')", [games]);
    await db.exec("INSERT INTO public.role_mappings (discord_role_id, global_role) VALUES ('100000000000000003', 'ADMIN')");
  });

  it("refuses a second role for the same place and a half-filled row", async () => {
    await expect(db.query("INSERT INTO public.role_mappings (discord_role_id, team_id, team_role) VALUES ('100000000000000009', $1, 'member')", [games]))
      .rejects.toThrow(/role_mappings_team_idx/);
    await expect(db.exec("INSERT INTO public.role_mappings (discord_role_id, global_role) VALUES ('100000000000000008', 'ADMIN')"))
      .rejects.toThrow(/role_mappings_global_idx/);
    await expect(db.query("INSERT INTO public.role_mappings (discord_role_id, team_id, global_role) VALUES ('100000000000000007', $1, 'ADMIN')", [games]))
      .rejects.toThrow(/check/);
    await expect(db.exec("INSERT INTO public.role_mappings (discord_role_id, global_role) VALUES ('abc', 'MODERATOR')"))
      .rejects.toThrow(/check/);
  });

  it("keeps the mappings away from signed-in users", async () => {
    await expect(db.exec("SET ROLE authenticated; SELECT * FROM public.role_mappings")).rejects.toThrow(/permission denied/);
    await db.exec("RESET ROLE");
  });

  it("accepts the sync commands in the bot queue", async () => {
    await db.exec(`INSERT INTO bot_commands (type, payload, requested_by) VALUES ('member_sync', '{}', '1'), ('role_mapping_sync', '{}', '1')`);
  });
});
