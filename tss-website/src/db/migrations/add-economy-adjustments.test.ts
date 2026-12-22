// add-economy-adjustments.sql on PGlite: corrections change the balance and
// leave a row, never push a balance below zero, undo once, and stay out of
// reach of signed-in users.
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { STUBS } from "./test-db";
import { beforeAll, describe, expect, it } from "vitest";

const sql = readFileSync(path.join(__dirname, "add-economy-adjustments.sql"), "utf8");
let db: PGlite;

const adjust = (field: string, delta: number | null, flag: boolean | null) =>
  db.query<{ id: number; before_value: string; after_value: string }>(
    "SELECT * FROM public.admin_adjust_economy('u1', $1, $2, $3, 'Zwrot za błąd', 'admin')", [field, delta, flag],
  ).then((r) => r.rows[0]);
const profile = () => db.query<{ money: string; pln_balance: string; vip_status: boolean }>(
  "SELECT money::text, pln_balance::text, vip_status FROM public.profiles WHERE id = 'u1'",
).then((r) => r.rows[0]);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  await db.exec(`ALTER TABLE public.profiles ADD COLUMN money bigint DEFAULT 0, ADD COLUMN bank bigint DEFAULT 0,
    ADD COLUMN pln_balance numeric(10,2) DEFAULT 0, ADD COLUMN vip_status boolean DEFAULT false,
    ADD COLUMN svip_status boolean DEFAULT false, ADD COLUMN mvip_status boolean DEFAULT false;
    INSERT INTO public.profiles (id, money) VALUES ('u1', 100)`);
  await db.exec(sql);
  await db.exec(sql);
}, 60_000);

describe("add-economy-adjustments.sql", () => {
  it("adds coins and PLN, sets VIP, and records before/after", async () => {
    expect(await adjust("money", 50, null)).toMatchObject({ before_value: "100", after_value: "150" });
    expect(await adjust("pln_balance", 2.5, null)).toMatchObject({ before_value: "0.00", after_value: "2.50" });
    expect(await adjust("vip_status", null, true)).toMatchObject({ before_value: "false", after_value: "true" });
    expect(await profile()).toEqual({ money: "150", pln_balance: "2.50", vip_status: true });
  });

  it("refuses a balance below zero, fractions of coins and unknown fields", async () => {
    await expect(adjust("money", -151, null)).rejects.toThrow(/insufficient_funds/);
    await expect(adjust("money", 1.5, null)).rejects.toThrow(/bad_amount/);
    await expect(adjust("xp", 5, null)).rejects.toThrow(/bad_field/);
    expect((await profile()).money).toBe("150");
  });

  it("undoes a correction once", async () => {
    const { id } = await adjust("money", -20, null);
    const revert = (target: number) => db.query(`SELECT * FROM public.admin_revert_economy(${target}, 'owner')`);
    await revert(id);
    expect((await profile()).money).toBe("150");
    await expect(revert(id)).rejects.toThrow(/already_reverted/);
    const vip = (await db.query<{ id: number }>("SELECT id FROM public.economy_adjustments WHERE field = 'vip_status'")).rows[0].id;
    await revert(vip);
    expect((await profile()).vip_status).toBe(false);
  });

  it("is out of reach of signed-in users", async () => {
    await expect(db.exec("SET ROLE authenticated; SELECT * FROM public.economy_adjustments")).rejects.toThrow(/permission denied/);
    await db.exec("RESET ROLE");
    await expect(db.exec("SET ROLE authenticated; SELECT public.admin_adjust_economy('u1', 'money', 1000, null, 'xxx', 'me')")).rejects.toThrow(/permission denied/);
    await db.exec("RESET ROLE");
  });
});
