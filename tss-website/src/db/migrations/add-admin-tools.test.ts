// add-admin-tools.sql on PGlite: runs twice, keeps the audit log away from
// browser roles, and widens the bot command / mod action types only where
// those bot tables exist.
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { STUBS } from "./test-db";
import { beforeAll, describe, expect, it } from "vitest";

const sql = readFileSync(path.join(__dirname, "add-admin-tools.sql"), "utf8");
const botTables = readFileSync(path.join(__dirname, "../../../../tss-dc-bot/db/bot_commands_schema.sql"), "utf8");
const modActions = readFileSync(path.join(__dirname, "../../../../tss-dc-bot/db/mod_actions_schema.sql"), "utf8");

describe("add-admin-tools.sql", () => {
  it("runs without the bot tables", async () => {
    const db = new PGlite();
    await db.exec(STUBS);
    await db.exec(sql);
    await db.exec(sql);
    await db.exec("INSERT INTO public.admin_audit_log (actor_id, action) VALUES ('1', 'user.update')");
  }, 60_000);

  describe("with the bot tables", () => {
    let db: PGlite;
    beforeAll(async () => {
      db = new PGlite();
      await db.exec(STUBS);
      await db.exec(botTables);
      await db.exec(modActions);
      await db.exec(sql);
      await db.exec(sql);
    }, 60_000);

    it("accepts the new command types and still refuses unknown ones", async () => {
      await db.exec(`INSERT INTO bot_commands (type, payload, requested_by) VALUES ('announcement', '{}', '1'), ('mod_unban', '{}', '1')`);
      await expect(db.exec(`INSERT INTO bot_commands (type, payload, requested_by) VALUES ('mod_nuke', '{}', '1')`)).rejects.toThrow(/bot_commands_type_check/);
    });

    it("records an unban", async () => {
      await db.exec(`INSERT INTO mod_actions (type, user_id, moderator_id, reason) VALUES ('unban', '2', '1', 'x')`);
    });

    it("keeps the audit log away from signed-in users", async () => {
      await expect(db.exec("SET ROLE authenticated; SELECT * FROM public.admin_audit_log")).rejects.toThrow(/permission denied/);
      await db.exec("RESET ROLE");
    });
  });
});
