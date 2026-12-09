// add-notification-mutes.sql and add-site-presence-buckets.sql on PGlite:
// a muted kind never reaches the inbox, moderation can't be muted, and the
// presence buckets count distinct sessions.
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { STUBS } from "./test-db";
import { beforeAll, describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(path.join(__dirname, f), "utf8");
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  await db.exec("INSERT INTO public.profiles (id) VALUES ('111'), ('222')");
  for (const f of ["add-projects.sql", "add-community.sql", "add-notifications.sql",
                   "add-notification-mutes.sql", "add-notification-mutes.sql",
                   "add-site-presence-buckets.sql"]) {
    await db.exec(read(f));
  }
}, 60_000);

const kinds = async () =>
  (await db.query<{ kind: string }>("SELECT kind FROM public.notifications WHERE recipient_id = '111' ORDER BY id"))
    .rows.map((r) => r.kind);

describe("notification mutes", () => {
  it("drop muted kinds and keep the rest", async () => {
    await db.exec("UPDATE public.profiles SET notifications_muted = '{follow}' WHERE id = '111'");
    await db.exec("SELECT public.notify('111', 'follow', '222')");
    await db.exec("SELECT public.notify('111', 'comment', '222')");
    expect(await kinds()).toEqual(["comment"]);
  });

  it("refuse to mute moderation notices", async () => {
    await expect(
      db.exec("UPDATE public.profiles SET notifications_muted = '{moderation}' WHERE id = '111'")
    ).rejects.toThrow(/profiles_notifications_muted_kinds/);
  });
});

describe("site_presence_buckets", () => {
  it("counts distinct sessions per bucket, split by signed in", async () => {
    await db.exec(`
      CREATE TABLE public.site_presence (session_id text, user_id text, seen_at timestamptz);
      INSERT INTO public.site_presence VALUES
        ('s1', NULL, '2026-12-09 10:01Z'), ('s1', NULL, '2026-12-09 10:05Z'),
        ('s2', 'u2', '2026-12-09 10:10Z'), ('s3', NULL, '2026-12-09 10:20Z'),
        ('s0', NULL, '2026-12-09 08:00Z');`);
    const { rows } = await db.query<{ bucket: Date; total: number; logged_in: number; anonymous: number }>(
      "SELECT bucket, total::int, logged_in::int, anonymous::int FROM public.site_presence_buckets('2026-12-09 10:00Z', 900)"
    );
    expect(rows.map((r) => [r.bucket.toISOString(), r.total, r.logged_in, r.anonymous])).toEqual([
      ["2026-12-09T10:00:00.000Z", 2, 1, 1],
      ["2026-12-09T10:15:00.000Z", 1, 0, 1],
    ]);
  });

  it("is not callable by signed-in users", async () => {
    await expect(db.transaction(async (tx) => {
      await tx.exec("SET LOCAL ROLE authenticated");
      await tx.query("SELECT * FROM public.site_presence_buckets(now())");
    })).rejects.toThrow(/permission denied/);
  });
});
