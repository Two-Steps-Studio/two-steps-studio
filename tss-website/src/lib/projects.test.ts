import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { RESERVED_SLUGS, isProjectSlug, localizeProject, projectJsonLd, projectPath, slugify } from "./projects";

const base = { title_pl: "Gra", title_en: null, summary_pl: "Opis", summary_en: null, body_pl: "Treść", body_en: null };

describe("localizeProject", () => {
  it("serves Polish on /pl, never as a fallback", () => {
    expect(localizeProject({ ...base, title_en: "Game" }, "pl")).toEqual({
      title: "Gra", summary: "Opis", body: "Treść", fallback: false,
    });
  });

  it("falls back to Polish per field on /en and says so", () => {
    expect(localizeProject({ ...base, title_en: "Game" }, "en")).toEqual({
      title: "Game", summary: "Opis", body: "Treść", fallback: true,
    });
  });

  it("is not a fallback when English is complete or Polish is empty too", () => {
    const full = { title_pl: "Gra", title_en: "Game", summary_pl: null, summary_en: null, body_pl: "", body_en: "  " };
    expect(localizeProject(full, "en").fallback).toBe(false);
  });
});

describe("slugs", () => {
  it("accepts lowercase words joined by dashes", () => {
    expect(isProjectSlug("space-run-2")).toBe(true);
    for (const bad of ["Space", "space--run", "-space", "space-", "zażółć", "shop", "a".repeat(81)]) {
      expect(isProjectSlug(bad)).toBe(false);
    }
  });

  it("reserves exactly what the database reserves", () => {
    const sql = readFileSync(path.join(__dirname, "../db/migrations/add-projects.sql"), "utf8");
    const check = sql.match(/projects_slug_not_reserved CHECK \(\s*slug NOT IN \(([^)]*)\)/);
    const dbSlugs = [...(check?.[1] ?? "").matchAll(/'([a-z]+)'/g)].map((m) => m[1]);
    expect(dbSlugs).toEqual([...RESERVED_SLUGS]);
  });

  it("builds the island path", () => {
    expect(projectPath({ island: "games", slug: "space-run" })).toBe("/games/space-run");
  });
});

describe("slugify", () => {
  it("turns a Polish title into a valid slug", () => {
    expect(slugify("Zażółć Gęślą Jaźń!")).toBe("zazolc-gesla-jazn");
    expect(slugify("  Noc w lesie 2  ")).toBe("noc-w-lesie-2");
    expect(isProjectSlug(slugify("Łódź --- Story"))).toBe(true);
  });

  it("never suggests a reserved name", () => {
    expect(slugify("Shop")).toBe("shop-project");
    expect(isProjectSlug(slugify("New"))).toBe(true);
  });
});

describe("projectJsonLd", () => {
  const p = { ...base, island: "games" as const, slug: "gra", cover_url: null, updated_at: "2026-12-01T00:00:00Z" };

  it("marks a Games project as a VideoGame with an absolute, localized url", () => {
    const ld = projectJsonLd(p, "en");
    expect(ld["@type"]).toBe("VideoGame");
    expect(ld.url).toBe("https://twostepsstudio.gg/en/games/gra");
    expect(ld.name).toBe("Gra");
    expect(ld.image).toBeUndefined();
  });

  it("uses CreativeWork on the other islands", () => {
    expect(projectJsonLd({ ...p, island: "records" }, "pl")["@type"]).toBe("CreativeWork");
  });
});
