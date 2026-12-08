import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { STUBS } from "./test-db";

const read = (f: string) => readFileSync(path.join(__dirname, f), "utf8");

let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  await db.exec(`
    INSERT INTO public.news (title, content, published_at) VALUES
      ('Nowa wyspa: Gęśla Jaźń!', 'treść', now()),
      ('???', 'bez liter', now()),
      ('Nowa wyspa: Gęśla Jaźń!', 'duplikat tytułu', NULL);
  `);
  await db.exec(read("add-projects.sql"));
  await db.exec(read("add-journal.sql"));
}, 60_000);

describe("journal migration", () => {
  it("gives every existing row a unique, valid slug", async () => {
    const { rows } = await db.query<{ slug: string; kind: string }>(
      "SELECT slug, kind FROM public.news ORDER BY id"
    );
    expect(rows.map((r) => r.slug)).toEqual(["nowa-wyspa-gesla-jazn-1", "wpis-2", "nowa-wyspa-gesla-jazn-3"]);
    expect(rows.every((r) => r.kind === "news")).toBe(true);
  });

  it("fills the slug of new rows from the title", async () => {
    const { rows } = await db.query<{ id: number; slug: string }>(
      "INSERT INTO public.news (title, kind) VALUES ('Devlog #1', 'devlog') RETURNING id, slug"
    );
    expect(rows[0].slug).toBe(`devlog-1-${rows[0].id}`);
  });

  it("keeps a slug that was given", async () => {
    const { rows } = await db.query<{ slug: string }>(
      "INSERT INTO public.news (title, slug) VALUES ('X', 'moj-wpis') RETURNING slug"
    );
    expect(rows[0].slug).toBe("moj-wpis");
  });

  it("refuses unknown kinds, bad and duplicate slugs", async () => {
    await expect(db.query("INSERT INTO public.news (title, kind) VALUES ('X', 'blog')")).rejects.toThrow(/news_kind_check/);
    await expect(db.query("INSERT INTO public.news (title, slug) VALUES ('X', 'Zły Slug')")).rejects.toThrow(/news_slug_format/);
    await expect(db.query("INSERT INTO public.news (title, slug) VALUES ('X', 'moj-wpis')")).rejects.toThrow(/news_slug_key/);
  });

  it("can run twice", async () => {
    await db.exec(read("add-journal.sql"));
  });
});
