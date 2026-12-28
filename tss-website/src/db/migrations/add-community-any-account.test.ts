// Runs the whole bundle on PGlite and checks what an account without Discord
// may do in the community, and where it is still held back.
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { MORE_STUBS, STUBS } from "./test-db";

const uuid = (n: number) => `00000000-0000-0000-0000-00000000000${n}`;
const DISCORD = uuid(1);
const GOOGLE = uuid(2); // older than a day
const FRESH = uuid(3);
const UNCONFIRMED = uuid(4);
const NAMESAKE = uuid(5);

let db: PGlite;
const as = <T,>(who: string, sql: string, params: unknown[] = []) =>
  db.transaction(async (tx) => {
    await tx.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [who]);
    await tx.exec("SET LOCAL ROLE authenticated");
    return tx.query<T>(sql, params);
  });
const post = async (who: string, body = "Cześć") =>
  (await as<{ id: string; author_id: string }>(who, "INSERT INTO public.posts (body) VALUES ($1) RETURNING id, author_id", [body])).rows[0];

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  await db.exec(MORE_STUBS);
  await db.exec("CREATE UNIQUE INDEX ON public.profiles (username)"); // as in schema.sql
  await db.exec(readFileSync(path.join(__dirname, "../rebuild-all.sql"), "utf8"));
  const user = (id: string, name: string, confirmed: boolean, age: string) =>
    db.query(
      `INSERT INTO auth.users (id, raw_user_meta_data, email_confirmed_at, created_at)
       VALUES ($1, jsonb_build_object('full_name', $2::text, 'provider_id', '111'), CASE WHEN $3 THEN now() END, now() - $4::interval)`,
      [id, name, confirmed, age]
    );
  await user(DISCORD, "Ada", true, "0 days");
  await user(GOOGLE, "Jan Kowalski", true, "2 days");
  await user(FRESH, "Ola Nowak", true, "0 days");
  await user(UNCONFIRMED, "Zła Osoba", false, "2 days");
  await user(NAMESAKE, "Jan Inny", true, "2 days");
  await db.query("INSERT INTO auth.identities (user_id, provider, provider_id) VALUES ($1, 'discord', '111')", [DISCORD]);
  await db.exec("INSERT INTO public.profiles (id, username) VALUES ('111', 'Ada')");
}, 60_000);

describe("an account without Discord", () => {
  it("posts as itself, whatever its editable metadata claims", async () => {
    expect((await post(GOOGLE)).author_id).toBe(GOOGLE);
    expect((await post(DISCORD)).author_id).toBe("111");
  });

  it("gets a profile with the first name only, and a free one when it is taken", async () => {
    await post(NAMESAKE);
    const { rows } = await db.query<{ id: string; username: string }>(
      "SELECT id, username FROM public.profiles WHERE id IN ($1, $2) ORDER BY id", [GOOGLE, NAMESAKE]
    );
    expect(rows[0].username).toBe("Jan");
    expect(rows[1].username).toMatch(/^Jan-[0-9a-f]{6}$/);
  });

  it("comments, reacts, follows, and undoes only its own", async () => {
    const p = await post(DISCORD);
    await as(GOOGLE, "INSERT INTO public.post_comments (post_id, body) VALUES ($1, 'Super')", [p.id]);
    await as(GOOGLE, "INSERT INTO public.post_reactions (post_id, kind) VALUES ($1, 'fire')", [p.id]);
    await as(GOOGLE, "INSERT INTO public.follows (profile_id) VALUES ('111')");
    expect((await as(NAMESAKE, "DELETE FROM public.follows")).affectedRows).toBe(0);
    expect((await as(GOOGLE, "DELETE FROM public.follows")).affectedRows).toBe(1);
    expect((await as(GOOGLE, "DELETE FROM public.posts WHERE id = $1", [p.id])).affectedRows).toBe(0);
  });

  it("reads its own notifications and nobody else's", async () => {
    const p = await post(GOOGLE);
    await as(DISCORD, "INSERT INTO public.post_comments (post_id, body) VALUES ($1, 'Hej')", [p.id]);
    const read = async (who: string) =>
      (await as<{ recipient_id: string }>(who, "SELECT recipient_id FROM public.notifications")).rows;
    expect((await read(GOOGLE)).length).toBeGreaterThan(0);
    expect((await read(GOOGLE)).every((r) => r.recipient_id === GOOGLE)).toBe(true);
    expect(await read(NAMESAKE)).toHaveLength(0);
  });

  it("is refused until the e-mail address is confirmed", async () => {
    await expect(post(UNCONFIRMED)).rejects.toThrow(/confirmed e-mail/);
  });

  it("has lower limits on its first day", async () => {
    await post(FRESH);
    await post(FRESH);
    await expect(post(FRESH)).rejects.toThrow(/at most 2 per/);
  });

  it("cannot hide a post by reporting it, but the report is kept", async () => {
    const p = await post(DISCORD, "nie spam");
    for (const who of [GOOGLE, FRESH, NAMESAKE]) {
      await as(who, "INSERT INTO public.reports (target_type, target_id, reason) VALUES ('post', $1, 'spam')", [p.id]);
    }
    const { rows } = await db.query<{ hidden_at: string | null; n: number }>(
      "SELECT hidden_at, (SELECT count(*)::int FROM public.reports WHERE target_id = p.id::text) AS n FROM public.posts p WHERE id = $1", [p.id]
    );
    expect(rows[0]).toEqual({ hidden_at: null, n: 3 });
  });

  it("still cannot make a project", async () => {
    await expect(
      as(GOOGLE, "INSERT INTO public.projects (slug, island, title_pl) VALUES ('x-y', 'games', 'Gra')")
    ).rejects.toThrow(/Discord-linked/);
  });
});
