// src/db/rebuild-all.sql is what kenic pastes into the Supabase SQL Editor:
// it has to match the migrations and survive being run again.
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { STUBS } from "./migrations/test-db";
import { bundle } from "../../scripts/db/bundle-migrations.mjs";

const file = readFileSync(path.join(__dirname, "rebuild-all.sql"), "utf8");

// Production tables the first migration touches that STUBS leaves out.
const MORE_STUBS = `
  ALTER TABLE public.profiles
    ADD COLUMN username text, ADD COLUMN avatar_url text, ADD COLUMN background text,
    ADD COLUMN equipped_frame text, ADD COLUMN equipped_nick_color text,
    ADD COLUMN games_visible boolean, ADD COLUMN records_visible boolean,
    ADD COLUMN dev_visible boolean, ADD COLUMN language text, ADD COLUMN updated_at timestamptz,
    ADD COLUMN money bigint DEFAULT 0, ADD COLUMN referred_by text,
    ADD COLUMN referral_reward_paid boolean DEFAULT false, ADD COLUMN discord_id text,
    ADD COLUMN level int, ADD COLUMN xp int, ADD COLUMN weekly_xp int, ADD COLUMN bank bigint,
    ADD COLUMN discord_roles text[], ADD COLUMN total_messages int,
    ADD COLUMN total_voice_minutes int, ADD COLUMN joined_at timestamptz;
  ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
  CREATE TABLE public.shop_items (id text PRIMARY KEY, price bigint);
  CREATE TABLE public.user_inventory (user_id text, item_id text);
  ALTER TABLE public.user_inventory ENABLE ROW LEVEL SECURITY;
`;

describe("rebuild-all.sql", () => {
  it("is the current bundle of the migrations (run scripts/db/bundle-migrations.mjs)", () => {
    expect(file).toBe(bundle());
  });

  it("runs on a fresh database and again on top of itself", async () => {
    const db = new PGlite();
    await db.exec(STUBS);
    await db.exec(MORE_STUBS);
    await db.exec(file);
    await db.exec(file);
    // The file ends with a check query: every row must say true.
    const results = await db.exec(file);
    const check = results[results.length - 1].rows as { exists: boolean }[];
    expect(check.length).toBe(10);
    expect(check.every((r) => r.exists)).toBe(true);
  }, 60_000);
});
