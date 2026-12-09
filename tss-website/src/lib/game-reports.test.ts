import { describe, expect, it } from "vitest";
import { insertErrorResult, isMissingTable, parseGameReport } from "./game-reports";

describe("parseGameReport", () => {
  it("trims and keeps optional fields empty as null", () => {
    expect(parseGameReport({ kind: "bug", body: "  Crash on start  ", version: " ", platform: "" })).toEqual({
      kind: "bug",
      body: "Crash on start",
      version: null,
      platform: null,
    });
    expect(parseGameReport({ kind: "feedback", body: "More maps please", version: "1.2.0", platform: "linux" })).toMatchObject({
      version: "1.2.0",
      platform: "linux",
    });
  });

  it("rejects what the database would refuse", () => {
    expect(parseGameReport({ kind: "idea", body: "Long enough body" })).toBeNull();
    expect(parseGameReport({ kind: "bug", body: "short    " })).toBeNull();
    expect(parseGameReport({ kind: "bug", body: "x".repeat(2001) })).toBeNull();
    expect(parseGameReport({ kind: "bug", body: "Long enough body", version: "v".repeat(51) })).toBeNull();
    expect(parseGameReport({ kind: "bug", body: "Long enough body", platform: "xbox" })).toBeNull();
  });
});

describe("insert errors", () => {
  it("map to what the player is told", () => {
    expect(isMissingTable({ code: "PGRST205" })).toBe(true);
    expect(insertErrorResult({ code: "42P01" })).toBe("unavailable");
    expect(insertErrorResult({ code: "54000" })).toBe("rateLimited");
    expect(insertErrorResult({ code: "42501" })).toBe("needDiscord");
    expect(insertErrorResult({ code: "23514" })).toBe("error");
  });
});
