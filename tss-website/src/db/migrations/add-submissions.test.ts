// add-submissions.sql on PGlite: the browser cannot write, a sender reads
// only their own, the per-address limit, closed_at and the 12-month purge.
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { STUBS } from "./test-db";
import { beforeAll, describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(path.join(__dirname, f), "utf8");
const A = { uuid: "00000000-0000-0000-0000-00000000000a", discord: "111" };
let db: PGlite;

async function asUser<T>(sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [A.uuid]);
    await tx.exec("SET LOCAL ROLE authenticated");
    return tx.query<T>(sql, params);
  });
}

const insert = (email: string, profile: string | null = null) =>
  db.query<{ id: string }>(
    `INSERT INTO public.submissions (kind, profile_id, name, email, title, message)
     VALUES ('idea', $2, 'Ala', $1, 'Pomysł', 'Treść') RETURNING id`,
    [email, profile]
  );

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  await db.query("INSERT INTO public.profiles (id) VALUES ('111'), ('222')");
  await db.query("INSERT INTO auth.identities (user_id, provider, provider_id) VALUES ($1, 'discord', '111')", [A.uuid]);
  await db.exec(read("add-projects.sql"));
  await db.exec(`CREATE TABLE public.recruitment_applications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    status text NOT NULL DEFAULT 'pending', reviewed_at timestamptz)`);
  await db.exec(read("add-submissions.sql"));
  await db.exec(read("add-submissions.sql"));
}, 60_000);

describe("submissions", () => {
  it("are not writable from the browser and readable only by their sender", async () => {
    await insert("a@example.com", "111");
    await insert("b@example.com", "222");
    await expect(
      asUser("INSERT INTO public.submissions (kind, name, email, title, message) VALUES ('idea','x','x@x.pl','t','m')")
    ).rejects.toThrow(/permission denied/);
    const mine = await asUser<{ email: string }>("SELECT email FROM public.submissions");
    expect(mine.rows.map((r) => r.email)).toEqual(["a@example.com"]);
  });

  it("allow 5 per address per day, case-insensitive", async () => {
    for (let i = 0; i < 5; i++) await insert(i % 2 ? "Limit@Example.com" : "limit@example.com");
    await expect(insert("LIMIT@example.com")).rejects.toThrow(/Too many submissions/);
  });

  it("stamp closed_at on a decision and clear it when reopened", async () => {
    const { rows } = await insert("c@example.com");
    const id = rows[0].id;
    const closed = await db.query<{ closed_at: string | null }>(
      "UPDATE public.submissions SET status = 'accepted' WHERE id = $1 RETURNING closed_at", [id]
    );
    expect(closed.rows[0].closed_at).not.toBeNull();
    const reopened = await db.query<{ closed_at: string | null }>(
      "UPDATE public.submissions SET status = 'in_review' WHERE id = $1 RETURNING closed_at", [id]
    );
    expect(reopened.rows[0].closed_at).toBeNull();
  });

  it("are purged 12 months after closing, recruitment decisions too", async () => {
    const { rows } = await insert("old@example.com");
    await db.query("UPDATE public.submissions SET status = 'rejected' WHERE id = $1", [rows[0].id]);
    await db.query("ALTER TABLE public.submissions DISABLE TRIGGER submissions_before_write");
    await db.query("UPDATE public.submissions SET closed_at = now() - interval '13 months' WHERE id = $1", [rows[0].id]);
    await db.query("ALTER TABLE public.submissions ENABLE TRIGGER submissions_before_write");
    await db.exec(`INSERT INTO public.recruitment_applications (status, reviewed_at) VALUES
      ('rejected', now() - interval '13 months'), ('pending', NULL), ('accepted', now() - interval '1 month')`);
    const purged = await db.query<{ n: number }>("SELECT public.purge_closed_submissions() AS n");
    expect(purged.rows[0].n).toBe(2);
    const left = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM public.recruitment_applications");
    expect(left.rows[0].n).toBe(2);
  });

  it("purge is not callable from the browser", async () => {
    await expect(asUser("SELECT public.purge_closed_submissions()")).rejects.toThrow(/permission denied/);
  });
});
