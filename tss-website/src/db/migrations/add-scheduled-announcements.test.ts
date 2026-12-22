// add-scheduled-announcements.sql on PGlite: runs twice over the bot's
// bot_commands table, keeps old rows, accepts a send time and 'cancelled'.
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { STUBS } from "./test-db";
import { beforeAll, describe, expect, it } from "vitest";

const sql = readFileSync(path.join(__dirname, "add-scheduled-announcements.sql"), "utf8");
const botCommands = readFileSync(path.join(__dirname, "../../../../tss-dc-bot/db/bot_commands_schema.sql"), "utf8");
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  await db.exec(sql); // no bot_commands yet: does nothing
  await db.exec(botCommands);
  await db.exec(`INSERT INTO bot_commands (type, payload, requested_by) VALUES ('giveaway_start', '{}', '1')`);
  await db.exec(sql);
  await db.exec(sql);
}, 60_000);

describe("add-scheduled-announcements.sql", () => {
  it("keeps old rows due now and lets a row wait or be cancelled", async () => {
    expect((await db.query<{ run_at: null }>("SELECT run_at FROM bot_commands")).rows).toEqual([{ run_at: null }]);
    await db.exec(`INSERT INTO bot_commands (type, payload, requested_by, run_at) VALUES ('giveaway_start', '{}', '1', now() + interval '1 day')`);
    await db.exec(`UPDATE bot_commands SET status = 'cancelled' WHERE run_at IS NOT NULL`);
    await expect(db.exec(`UPDATE bot_commands SET status = 'lost'`)).rejects.toThrow(/check/);
  });
});
