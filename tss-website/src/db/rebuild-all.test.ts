// src/db/rebuild-all.sql is what kenic pastes into the Supabase SQL Editor:
// it has to match the migrations and survive being run again.
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { MORE_STUBS, STUBS } from "./migrations/test-db";
import { bundle } from "../../scripts/db/bundle-migrations.mjs";

const file = readFileSync(path.join(__dirname, "rebuild-all.sql"), "utf8");

describe("rebuild-all.sql", () => {
  it("is the current bundle of the migrations (run scripts/db/bundle-migrations.mjs)", () => {
    expect(file).toBe(bundle());
  });

  it("runs on a fresh database and again on top of itself", async () => {
    const db = new PGlite();
    await db.exec(STUBS);
    await db.exec(MORE_STUBS);
    await db.exec(file);
    await db.exec(file);
    // The file ends with a check query: every row must say true.
    const results = await db.exec(file);
    const check = results[results.length - 1].rows as { exists: boolean }[];
    expect(check.length).toBe(10);
    expect(check.every((r) => r.exists)).toBe(true);
  }, 60_000);
});
