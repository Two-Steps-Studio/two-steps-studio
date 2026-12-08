// Runs add-projects.sql against real Postgres (PGlite, in-process) with the
// Supabase pieces it relies on stubbed: roles, auth.uid(), auth.identities
// and auth_discord_id() from secure-profile-identity.sql. Checks the RLS,
// grants and triggers the browser goes through, and the games backfill.
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const MIGRATION = readFileSync(path.join(__dirname, "add-projects.sql"), "utf8");

const STUBS = `
  CREATE ROLE anon NOLOGIN;
  CREATE ROLE authenticated NOLOGIN;
  CREATE ROLE service_role NOLOGIN BYPASSRLS;
  CREATE SCHEMA auth;
  GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  CREATE TABLE auth.identities (user_id uuid, provider text, provider_id text,
    created_at timestamptz DEFAULT now());
  CREATE FUNCTION public.auth_discord_id() RETURNS text LANGUAGE sql STABLE
    SECURITY DEFINER SET search_path = '' AS $$
      SELECT i.provider_id FROM auth.identities i
      WHERE i.user_id = auth.uid() AND i.provider = 'discord'
      ORDER BY i.created_at LIMIT 1 $$;
  CREATE TABLE public.profiles (id text PRIMARY KEY);
  CREATE TABLE public.games (id serial PRIMARY KEY, title text NOT NULL,
    short_description text, full_description text, thumbnail_url text,
    banner_url text, status text DEFAULT 'draft', visibility text DEFAULT 'private',
    featured boolean DEFAULT false, created_at timestamptz DEFAULT now());
  CREATE TABLE public.music_tracks (id serial PRIMARY KEY);
  CREATE TABLE public.podcast_series (id serial PRIMARY KEY);
  GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
`;

const USERS = {
  a: { uuid: "00000000-0000-0000-0000-00000000000a", discord: "111" },
  b: { uuid: "00000000-0000-0000-0000-00000000000b", discord: "222" },
};
type Who = keyof typeof USERS | "anon";

let db: PGlite;

/** Run one statement as a browser session (anon or a signed-in user). */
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

async function createProject(who: Who, slug: string, extra = "") {
  const res = await as<{ id: string }>(
    who,
    `INSERT INTO public.projects (slug, island, title_pl${extra ? ", " + extra.split("=")[0] : ""})
     VALUES ($1, 'games', 'Tytuł'${extra ? ", " + extra.split("=")[1] : ""}) RETURNING id`,
    [slug]
  );
  return res.rows[0].id;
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
  await db.exec(`
    INSERT INTO public.games (title, status, visibility, banner_url) VALUES
      ('Zażółć Gęślą Jaźń', 'published', 'public', 'https://cdn.example/b.png'),
      ('About', 'published', 'public', NULL),
      ('Space Run', 'coming_soon', 'public', 'http://insecure.example/x.png'),
      ('Space Run', 'draft', 'public', NULL),
      ('!!!', 'archived', 'unlisted', NULL);
  `);
  await db.exec(MIGRATION);
}, 60_000);

describe("games backfill", () => {
  it("makes one TSS project per game with a safe, unique slug", async () => {
    const { rows } = await db.query<{
      title: string; slug: string; status: string; visibility: string;
      relation: string; cover_url: string | null;
    }>(`SELECT g.title, p.slug, p.status, p.visibility, p.relation, p.cover_url
        FROM public.games g JOIN public.projects p ON p.id = g.project_id ORDER BY g.id`);
    expect(rows.map((r) => r.slug)).toEqual([
      "zazolc-gesla-jazn", "about-2", "space-run-3", "space-run-4", "game-5",
    ]);
    expect(rows.map((r) => r.status)).toEqual([
      "released", "released", "development", "development", "archived",
    ]);
    // A draft never becomes visible just by being backfilled.
    expect(rows[3].visibility).toBe("private");
    expect(rows[4].visibility).toBe("unlisted");
    expect(rows.every((r) => r.relation === "original")).toBe(true);
    // Only https covers pass the column check.
    expect(rows[0].cover_url).toBe("https://cdn.example/b.png");
    expect(rows[2].cover_url).toBeNull();
  });

  it("does nothing the second time", async () => {
    await db.exec(MIGRATION);
    const { rows } = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM public.projects");
    expect(rows[0].n).toBe(5);
  });
});

describe("projects RLS", () => {
  it("shows guests public and unlisted projects, never private ones", async () => {
    const { rows } = await as<{ slug: string }>("anon", "SELECT slug FROM public.projects ORDER BY slug");
    expect(rows.map((r) => r.slug)).toEqual(["about-2", "game-5", "space-run-3", "zazolc-gesla-jazn"]);
  });

  it("lets a user create a community project and makes them its owner", async () => {
    const id = await createProject("a", "moja-gra");
    const { rows } = await db.query<{ relation: string; created_by: string; role: string; status: string }>(
      `SELECT p.relation, p.created_by, m.role, m.status FROM public.projects p
       JOIN public.project_members m ON m.project_id = p.id WHERE p.id = $1`,
      [id]
    );
    expect(rows).toEqual([{ relation: "community", created_by: "111", role: "owner", status: "active" }]);
  });

  it("refuses relation / featured from the browser", async () => {
    await expect(createProject("a", "oficjalna", "relation='original'")).rejects.toThrow(/permission denied/);
    await expect(createProject("a", "wyrozniona", "featured=true")).rejects.toThrow(/permission denied/);
  });

  it("refuses reserved and malformed slugs", async () => {
    await expect(createProject("a", "shop")).rejects.toThrow(/projects_slug_not_reserved/);
    await expect(createProject("a", "Zla Nazwa")).rejects.toThrow(/projects_slug_format/);
  });

  it("does not let guests write", async () => {
    await expect(createProject("anon", "gosc")).rejects.toThrow(/permission denied/);
  });

  it("does not let a stranger edit, delete or see a private project", async () => {
    const id = await createProject("a", "prywatna", "visibility='private'");
    const upd = await as("b", "UPDATE public.projects SET title_pl = 'x' WHERE id = $1", [id]);
    expect(upd.affectedRows).toBe(0);
    const del = await as("b", "DELETE FROM public.projects WHERE id = $1", [id]);
    expect(del.affectedRows).toBe(0);
    const sel = await as("b", "SELECT 1 FROM public.projects WHERE id = $1", [id]);
    expect(sel.rows).toHaveLength(0);
    const own = await as("a", "SELECT 1 FROM public.projects WHERE id = $1", [id]);
    expect(own.rows).toHaveLength(1);
  });
});

describe("project members", () => {
  let id: string;

  beforeAll(async () => {
    id = await createProject("a", "wspolna");
  });

  it("does not let anyone add themselves", async () => {
    await expect(
      as("b", "INSERT INTO public.project_members (project_id, profile_id, role) VALUES ($1, '222', 'owner')", [id])
    ).rejects.toThrow(/row-level security/);
  });

  it("an invitation gives no rights until it is accepted", async () => {
    await as("a", "INSERT INTO public.project_members (project_id, profile_id, role) VALUES ($1, '222', 'editor')", [id]);
    const before = await as("b", "UPDATE public.projects SET title_pl = 'B' WHERE id = $1", [id]);
    expect(before.affectedRows).toBe(0);

    const accepted = await as<{ ok: boolean }>("b", "SELECT public.accept_project_invite($1) AS ok", [id]);
    expect(accepted.rows[0].ok).toBe(true);
    const after = await as("b", "UPDATE public.projects SET title_pl = 'B' WHERE id = $1", [id]);
    expect(after.affectedRows).toBe(1);

    const { rows } = await db.query<{ invited_by: string; role: string }>(
      "SELECT invited_by, role FROM public.project_members WHERE project_id = $1 AND profile_id = '222'",
      [id]
    );
    expect(rows[0]).toEqual({ invited_by: "111", role: "editor" });
  });

  it("an editor cannot promote themselves, invite, or delete the project", async () => {
    await expect(
      as("b", "UPDATE public.project_members SET role = 'owner' WHERE project_id = $1", [id])
    ).rejects.toThrow(/permission denied/);
    await expect(
      as("b", "INSERT INTO public.project_members (project_id, profile_id) VALUES ($1, '111')", [id])
    ).rejects.toThrow(/row-level security/);
    const del = await as("b", "DELETE FROM public.projects WHERE id = $1", [id]);
    expect(del.affectedRows).toBe(0);
  });

  it("the last owner cannot leave, but can delete the project", async () => {
    await expect(
      as("a", "DELETE FROM public.project_members WHERE project_id = $1 AND profile_id = '111'", [id])
    ).rejects.toThrow(/at least one owner/);
    const del = await as("a", "DELETE FROM public.projects WHERE id = $1", [id]);
    expect(del.affectedRows).toBe(1);
    const left = await db.query("SELECT 1 FROM public.project_members WHERE project_id = $1", [id]);
    expect(left.rows).toHaveLength(0);
  });
});

describe("publishing rate limit", () => {
  it("allows 5 new projects a day per person", async () => {
    // a already created 2 projects above (moja-gra, prywatna).
    for (const slug of ["r1", "r2", "r3"]) await createProject("a", slug);
    await expect(createProject("a", "r4")).rejects.toThrow(/Too many new projects/);
  });
});
