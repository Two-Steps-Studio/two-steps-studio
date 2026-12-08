// Runs add-community.sql (after add-projects.sql) on PGlite and checks what
// the browser can and cannot do: authorship, rate limits, hidden content,
// comments/reactions following their post, follows, and auto-hide after
// three reports.
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { STUBS } from "./test-db";
import { beforeAll, describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(path.join(__dirname, f), "utf8");

const USERS = {
  a: { uuid: "00000000-0000-0000-0000-00000000000a", discord: "111" },
  b: { uuid: "00000000-0000-0000-0000-00000000000b", discord: "222" },
  c: { uuid: "00000000-0000-0000-0000-00000000000c", discord: "333" },
  d: { uuid: "00000000-0000-0000-0000-00000000000d", discord: "444" },
};
type Who = keyof typeof USERS | "anon";

let db: PGlite;

async function as<T>(who: Who, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    if (who === "anon") {
      await tx.exec("SET LOCAL ROLE anon");
    } else {
      await tx.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [USERS[who].uuid]);
      await tx.exec("SET LOCAL ROLE authenticated");
    }
    return tx.query<T>(sql, params);
  });
}

async function post(who: Who, body = "Cześć!", projectId: string | null = null) {
  const res = await as<{ id: string; author_id: string }>(
    who,
    "INSERT INTO public.posts (body, project_id) VALUES ($1, $2) RETURNING id, author_id",
    [body, projectId]
  );
  return res.rows[0];
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  for (const u of Object.values(USERS)) {
    await db.query("INSERT INTO public.profiles (id) VALUES ($1)", [u.discord]);
    await db.query(
      "INSERT INTO auth.identities (user_id, provider, provider_id) VALUES ($1, 'discord', $2)",
      [u.uuid, u.discord]
    );
  }
  await db.exec(read("add-projects.sql"));
  await db.exec(read("add-community.sql"));
  await db.exec(read("add-community.sql")); // runs twice without errors
}, 60_000);

describe("posts", () => {
  it("are written as the caller, whatever author_id the browser claims", async () => {
    // author_id is not even insertable from the browser.
    await expect(
      as("a", "INSERT INTO public.posts (author_id, body) VALUES ('222', 'x')")
    ).rejects.toThrow(/permission denied/);
    const p = await post("a");
    expect(p.author_id).toBe("111");
  });

  it("can only be edited and deleted by their author", async () => {
    const p = await post("a", "pierwotny");
    const upd = await as("b", "UPDATE public.posts SET body = 'x' WHERE id = $1", [p.id]);
    expect(upd.affectedRows).toBe(0);
    const del = await as("b", "DELETE FROM public.posts WHERE id = $1", [p.id]);
    expect(del.affectedRows).toBe(0);
    const own = await as<{ edited_at: string | null }>(
      "a", "UPDATE public.posts SET body = 'poprawiony' WHERE id = $1 RETURNING edited_at", [p.id]
    );
    expect(own.rows[0].edited_at).not.toBeNull();
  });

  it("cannot be hidden or un-hidden from the browser", async () => {
    const p = await post("a");
    await expect(
      as("a", "UPDATE public.posts SET hidden_at = NULL WHERE id = $1", [p.id])
    ).rejects.toThrow(/permission denied/);
  });

  it("are refused for guests and empty bodies", async () => {
    await expect(post("anon")).rejects.toThrow(/permission denied/);
    await expect(post("a", "   ")).rejects.toThrow(/posts_body_check/);
  });

  it("about a project are for its members only", async () => {
    const res = await as<{ id: string }>(
      "b", "INSERT INTO public.projects (slug, island, title_pl) VALUES ('gra-b', 'games', 'Gra') RETURNING id"
    );
    const projectId = res.rows[0].id;
    await expect(post("a", "nie moje", projectId)).rejects.toThrow(/row-level security/);
    expect((await post("b", "moje", projectId)).author_id).toBe("222");
  });

  it("stop at 10 per hour per person", async () => {
    const { rows } = await db.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM public.posts WHERE author_id = '444'"
    );
    for (let i = rows[0].n; i < 10; i++) await post("d", `post ${i}`);
    await expect(post("d", "jedenasty")).rejects.toThrow(/Rate limit/);
  });
});

describe("comments and reactions", () => {
  it("follow their post and are written as the caller", async () => {
    const p = await post("a");
    const c = await as<{ author_id: string }>(
      "b", "INSERT INTO public.post_comments (post_id, body) VALUES ($1, 'Super') RETURNING author_id", [p.id]
    );
    expect(c.rows[0].author_id).toBe("222");
    await as("b", "INSERT INTO public.post_reactions (post_id, kind) VALUES ($1, 'fire')", [p.id]);
    await expect(
      as("b", "INSERT INTO public.post_reactions (post_id, kind) VALUES ($1, 'fire')", [p.id])
    ).rejects.toThrow(/duplicate key/);
    await expect(
      as("b", "INSERT INTO public.post_reactions (post_id, kind) VALUES ($1, 'poop')", [p.id])
    ).rejects.toThrow(/post_reactions_kind_check/);
  });

  it("lets the post's author remove someone else's comment, not the other way round", async () => {
    const p = await post("a");
    const c = await as<{ id: string }>(
      "b", "INSERT INTO public.post_comments (post_id, body) VALUES ($1, 'hej') RETURNING id", [p.id]
    );
    const byStranger = await as("c", "DELETE FROM public.post_comments WHERE id = $1", [c.rows[0].id]);
    expect(byStranger.affectedRows).toBe(0);
    const byPostAuthor = await as("a", "DELETE FROM public.post_comments WHERE id = $1", [c.rows[0].id]);
    expect(byPostAuthor.affectedRows).toBe(1);
  });
});

describe("follows", () => {
  it("can follow a person or a project, never yourself", async () => {
    await as("a", "INSERT INTO public.follows (profile_id) VALUES ('222')");
    await expect(as("a", "INSERT INTO public.follows (profile_id) VALUES ('111')")).rejects.toThrow(
      /follows_check1/
    );
    await expect(as("a", "INSERT INTO public.follows (profile_id) VALUES ('222')")).rejects.toThrow(
      /duplicate key/
    );
    const del = await as("b", "DELETE FROM public.follows WHERE follower_id = '111'");
    expect(del.affectedRows).toBe(0);
    const guests = await as<{ n: number }>("anon", "SELECT count(*)::int AS n FROM public.follows");
    expect(guests.rows[0].n).toBe(1);
  });
});

describe("reports", () => {
  it("hide a post after three different people report it", async () => {
    const p = await post("a", "spam spam");
    const report = (who: Who) =>
      as(who, "INSERT INTO public.reports (target_type, target_id, reason) VALUES ('post', $1, 'spam')", [p.id]);
    await report("b");
    await expect(report("b")).rejects.toThrow(/duplicate key/);
    await report("c");
    let visible = await as("anon", "SELECT 1 FROM public.posts WHERE id = $1", [p.id]);
    expect(visible.rows).toHaveLength(1);
    await report("d");
    visible = await as("anon", "SELECT 1 FROM public.posts WHERE id = $1", [p.id]);
    expect(visible.rows).toHaveLength(0);
    // The author still sees it (and knows why), others cannot comment on it.
    const own = await as<{ hidden_reason: string }>(
      "a", "SELECT hidden_reason FROM public.posts WHERE id = $1", [p.id]
    );
    expect(own.rows[0].hidden_reason).toBe("reports");
    await expect(
      as("b", "INSERT INTO public.post_comments (post_id, body) VALUES ($1, 'x')", [p.id])
    ).rejects.toThrow(/row-level security/);
  });

  it("are private to the reporter", async () => {
    const mine = await as<{ n: number }>("b", "SELECT count(*)::int AS n FROM public.reports");
    expect(mine.rows[0].n).toBe(1);
    await expect(as("anon", "SELECT 1 FROM public.reports")).rejects.toThrow(/permission denied/);
  });
});
