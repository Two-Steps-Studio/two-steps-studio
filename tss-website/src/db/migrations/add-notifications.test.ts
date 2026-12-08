// add-notifications.sql on PGlite, after add-projects.sql and
// add-community.sql: which actions notify whom, and that a person only
// sees and changes their own notifications.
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
};
type Who = keyof typeof USERS;
let db: PGlite;

async function as<T>(who: Who, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [USERS[who].uuid]);
    await tx.exec("SET LOCAL ROLE authenticated");
    return tx.query<T>(sql, params);
  });
}
const inbox = (who: Who) =>
  as<{ kind: string; actor_id: string | null; data: Record<string, string> }>(
    who, "SELECT kind, actor_id, data FROM public.notifications ORDER BY id"
  ).then((r) => r.rows);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  for (const u of Object.values(USERS)) {
    await db.query("INSERT INTO public.profiles (id) VALUES ($1)", [u.discord]);
    await db.query("INSERT INTO auth.identities (user_id, provider, provider_id) VALUES ($1, 'discord', $2)", [u.uuid, u.discord]);
  }
  for (const f of ["add-projects.sql", "add-community.sql", "add-notifications.sql", "add-notifications.sql"]) {
    await db.exec(read(f));
  }
}, 60_000);

describe("notifications", () => {
  let postId: string;
  let projectId: string;

  it("tell a post's author about comments and reactions, never about their own", async () => {
    postId = (await as<{ id: string }>("a", "INSERT INTO public.posts (body) VALUES ('Hej') RETURNING id")).rows[0].id;
    await as("b", "INSERT INTO public.post_comments (post_id, body) VALUES ($1, 'Super')", [postId]);
    await as("a", "INSERT INTO public.post_comments (post_id, body) VALUES ($1, 'Dzięki')", [postId]);
    await as("b", "INSERT INTO public.post_reactions (post_id, kind) VALUES ($1, 'fire')", [postId]);
    await as("b", "INSERT INTO public.post_reactions (post_id, kind) VALUES ($1, 'heart')", [postId]);
    expect(await inbox("a")).toEqual([
      { kind: "comment", actor_id: "222", data: { excerpt: "Super" } },
      { kind: "reaction", actor_id: "222", data: { reaction: "fire" } },
    ]);
  });

  it("tell a person about a new follower and project followers about a post", async () => {
    await as("c", "INSERT INTO public.follows (profile_id) VALUES ('222')");
    projectId = (await as<{ id: string }>(
      "b", "INSERT INTO public.projects (slug, island, title_pl) VALUES ('gra', 'games', 'Gra') RETURNING id"
    )).rows[0].id;
    await as("c", "INSERT INTO public.follows (project_id) VALUES ($1)", [projectId]);
    await as("b", "INSERT INTO public.posts (body, project_id) VALUES ('Nowy build', $1)", [projectId]);
    expect((await inbox("b")).map((n) => n.kind)).toEqual(["follow"]);
    expect((await inbox("c")).map((n) => n.kind)).toEqual(["project_post"]);
  });

  it("tell an invitee about the invitation", async () => {
    await as("b", "INSERT INTO public.project_members (project_id, profile_id, role) VALUES ($1, '111', 'editor')", [projectId]);
    const a = await inbox("a");
    expect(a.at(-1)).toEqual({ kind: "invite", actor_id: "222", data: { role: "editor" } });
  });

  it("tell an author when a moderator hides or restores their post, not on auto-hide", async () => {
    await db.query("UPDATE public.posts SET hidden_at = now(), hidden_reason = 'reports' WHERE id = $1", [postId]);
    await db.query("UPDATE public.posts SET hidden_reason = 'moderator' WHERE id = $1", [postId]);
    await db.query("UPDATE public.posts SET hidden_at = NULL, hidden_reason = NULL WHERE id = $1", [postId]);
    const mod = (await inbox("a")).filter((n) => n.kind === "moderation").map((n) => n.data.action);
    expect(mod).toEqual(["hidden", "restored"]);
  });

  it("are private, readable and markable only by their recipient", async () => {
    const others = await as("b", "UPDATE public.notifications SET read_at = now() WHERE recipient_id = '111'");
    expect(others.affectedRows).toBe(0);
    const mine = await as("a", "UPDATE public.notifications SET read_at = now() WHERE read_at IS NULL");
    expect(mine.affectedRows).toBeGreaterThan(0);
    await expect(
      as("a", "INSERT INTO public.notifications (recipient_id, kind) VALUES ('222', 'follow')")
    ).rejects.toThrow(/permission denied/);
    await expect(as("a", "UPDATE public.notifications SET kind = 'follow'")).rejects.toThrow(/permission denied/);
  });
});
