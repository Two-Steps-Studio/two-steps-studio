// harden-economy-rpcs.sql on PGlite: the AFK table is closed to the anon
// key, the bot's coin functions run only as the service role, and the
// referral reward needs a Discord login.
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { STUBS } from "./test-db";
import { beforeAll, describe, expect, it } from "vitest";

const sql = readFileSync(path.join(__dirname, "harden-economy-rpcs.sql"), "utf8");
const DISCORD = { uuid: "00000000-0000-0000-0000-00000000000a", id: "111" };
const EMAIL = { uuid: "00000000-0000-0000-0000-00000000000b" };
let db: PGlite;

async function asUser<T>(uuid: string, query: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [uuid]);
    await tx.exec("SET LOCAL ROLE authenticated");
    return tx.query<T>(query, params);
  });
}

const money = async (id: string) =>
  (await db.query<{ money: number }>("SELECT money FROM public.profiles WHERE id = $1", [id])).rows[0].money;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  await db.exec(`
    ALTER TABLE public.profiles ADD COLUMN money int DEFAULT 0, ADD COLUMN referred_by text,
      ADD COLUMN referral_reward_paid boolean DEFAULT false;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT current_user::text $$;
    -- What Supabase does for a table made in the SQL Editor without RLS.
    CREATE TABLE public.afk_fishing_sessions (user_id text PRIMARY KEY, channel_id text);
    GRANT ALL ON public.afk_fishing_sessions TO anon, authenticated;
    CREATE FUNCTION public.increment_profile_money(p_user_id text, p_delta int) RETURNS void
      LANGUAGE sql AS $$ UPDATE public.profiles SET money = money + p_delta WHERE id = p_user_id $$;
  `);
  await db.query(
    `INSERT INTO public.profiles (id, referred_by) VALUES ('ref', NULL), ($1, 'ref'), ($2, 'ref')`,
    [DISCORD.id, EMAIL.uuid]
  );
  await db.query("INSERT INTO auth.identities (user_id, provider, provider_id) VALUES ($1, 'discord', $2)", [
    DISCORD.uuid,
    DISCORD.id,
  ]);
  await db.exec(sql);
  await db.exec(sql);
}, 60_000);

describe("harden-economy-rpcs", () => {
  it("closes afk_fishing_sessions to the anon key", async () => {
    const { rows } = await db.query<{ rls: boolean; anon: boolean; auth: boolean }>(`
      SELECT c.relrowsecurity AS rls,
             has_table_privilege('anon', 'public.afk_fishing_sessions', 'INSERT') AS anon,
             has_table_privilege('authenticated', 'public.afk_fishing_sessions', 'SELECT') AS auth
      FROM pg_class c WHERE c.oid = 'public.afk_fishing_sessions'::regclass`);
    expect(rows[0]).toEqual({ rls: true, anon: false, auth: false });
  });

  it("lets only the service role run the bot's coin functions", async () => {
    const can = async (role: string) =>
      (
        await db.query<{ ok: boolean }>(
          "SELECT has_function_privilege($1, 'public.increment_profile_money(text, int)', 'EXECUTE') AS ok",
          [role]
        )
      ).rows[0].ok;
    expect(await can("anon")).toBe(false);
    expect(await can("authenticated")).toBe(false);
    expect(await can("service_role")).toBe(true);
    await expect(
      asUser(DISCORD.uuid, "SELECT public.increment_profile_money($1, 1000000)", [DISCORD.id])
    ).rejects.toThrow(/permission denied/);
  });

  it("pays the referral only for an account with a Discord login", async () => {
    const email = await asUser<{ paid: boolean }>(EMAIL.uuid, "SELECT pay_referral_reward($1) AS paid", [EMAIL.uuid]);
    expect(email.rows[0].paid).toBe(false);
    expect(await money("ref")).toBe(0);

    const discord = await asUser<{ paid: boolean }>(DISCORD.uuid, "SELECT pay_referral_reward($1) AS paid", [
      DISCORD.id,
    ]);
    expect(discord.rows[0].paid).toBe(true);
    expect(await money("ref")).toBe(500);
  });
});
