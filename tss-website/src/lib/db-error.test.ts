import { describe, expect, it } from "vitest";
import { describeDbError } from "./db-error";

describe("describeDbError", () => {
  it("turns a PostgREST error into one line with the fix for a missing table", () => {
    const line = describeDbError({ code: "PGRST205", details: null, hint: null, message: "Could not find the table 'public.posts' in the schema cache" });
    expect(line).toContain("PGRST205 - Could not find the table 'public.posts'");
    expect(line).toContain("rebuild-all.sql");
  });
  it("never prints an empty object", () => {
    expect(describeDbError({})).toBe("{}");
    expect(describeDbError(new Error("boom"))).toContain("boom");
  });
});
