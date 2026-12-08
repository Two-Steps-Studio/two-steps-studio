import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { STUBS } from "./test-db";

const MIGRATION = readFileSync(path.join(__dirname, "add-profile-handles.sql"), "utf8");
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  // The real profiles columns the public_profiles view lists.
  await db.exec(`
    ALTER TABLE public.profiles
      ADD COLUMN discord_id text, ADD COLUMN username text, ADD COLUMN avatar_url text,
      ADD COLUMN level int, ADD COLUMN xp int, ADD COLUMN weekly_xp int,
      ADD COLUMN money bigint, ADD COLUMN bank bigint, ADD COLUMN equipped_frame text,
      ADD COLUMN equipped_nick_color text, ADD COLUMN background text,
      ADD COLUMN discord_roles jsonb, ADD COLUMN total_messages int,
      ADD COLUMN total_voice_minutes int, ADD COLUMN joined_at timestamptz,
      ADD COLUMN pln_balance numeric;
    INSERT INTO public.profiles (id, username, joined_at) VALUES
      ('1', 'Kenić Ąbc!', '2024-01-01'),
      ('2', 'kenic abc', '2025-01-01'),
      ('3', 'x', '2025-01-01'),
      ('4', NULL, NULL);
  `);
  await db.exec(MIGRATION);
}, 60_000);

const handleOf = async (id: string) =>
  (await db.query<{ handle: string }>("SELECT handle FROM public.profiles WHERE id = $1", [id])).rows[0].handle;

describe("profile handles", () => {
  it("backfills unique handles, oldest account keeps the plain one", async () => {
    expect(await handleOf("1")).toBe("kenic_abc");
    expect(await handleOf("2")).toBe("kenic_abc_2");
    expect(await handleOf("3")).toBe("user");
    expect(await handleOf("4")).toBe("user_2");
  });

  it("gives new accounts the next free handle", async () => {
    await db.exec("INSERT INTO public.profiles (id, username) VALUES ('5', 'Kenic ABC')");
    expect(await handleOf("5")).toBe("kenic_abc_3");
  });

  it("refuses bad handles and duplicates", async () => {
    await expect(db.query("UPDATE public.profiles SET handle = 'Ab' WHERE id = '5'")).rejects.toThrow(/profiles_handle_format/);
    await expect(db.query("UPDATE public.profiles SET handle = 'kenic_abc' WHERE id = '5'")).rejects.toThrow(/profiles_handle_key/);
  });

  it("regenerates a cleared handle", async () => {
    await db.exec("UPDATE public.profiles SET handle = NULL WHERE id = '5'");
    expect(await handleOf("5")).toBe("kenic_abc_3");
  });

  it("exposes the new columns but no balance in public_profiles", async () => {
    const { fields } = await db.query("SELECT * FROM public.public_profiles LIMIT 1");
    const cols = fields.map((f) => f.name);
    expect(cols).toContain("handle");
    expect(cols).toContain("show_projects");
    expect(cols).not.toContain("pln_balance");
  });

  it("can run twice", async () => {
    await db.exec(MIGRATION);
    expect(await handleOf("1")).toBe("kenic_abc");
  });
});

describe("add-films-island.sql", () => {
  it("lets projects and profile banners use the Films island", async () => {
    const read = (f: string) => readFileSync(path.join(__dirname, f), "utf8");
    await db.exec(read("add-projects.sql"));
    await expect(
      db.query("INSERT INTO public.projects (slug, island, title_pl) VALUES ('film-a', 'films', 'Film')")
    ).rejects.toThrow(/projects_island_check/);
    await db.exec(read("add-films-island.sql"));
    await db.exec(read("add-films-island.sql"));
    await db.query("INSERT INTO public.projects (slug, island, title_pl) VALUES ('film-a', 'films', 'Film')");
    await db.query("UPDATE public.profiles SET profile_island = 'films' WHERE id = '1'");
    await expect(
      db.query("UPDATE public.profiles SET profile_island = 'esport' WHERE id = '1'")
    ).rejects.toThrow(/profiles_island_check/);
  });
});
