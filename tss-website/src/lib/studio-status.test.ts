import { describe, expect, it } from "vitest";
import { servicesFromRows } from "./studio-status";

const now = Date.parse("2026-12-21T12:00:00Z");

describe("servicesFromRows", () => {
  it("lists every service, reads fresh rows and marks stale or missing ones unknown", () => {
    const rows = [
      { key: "site", ok: true, detail: "80 ms", since: "2026-12-20T10:00:00Z", checked_at: "2026-12-21T11:58:00Z" },
      { key: "zeano", ok: false, detail: "HTTP 502", since: "2026-12-21T11:40:00Z", checked_at: "2026-12-21T11:59:00Z" },
      { key: "database", ok: true, detail: "40 ms", since: "2026-12-20T10:00:00Z", checked_at: "2026-12-21T11:00:00Z" },
    ];
    expect(servicesFromRows(rows, now)).toEqual([
      { key: "site", state: "ok", detail: "80 ms", since: "2026-12-20T10:00:00Z" },
      { key: "database", state: "unknown", detail: "bot nie sprawdza", since: "2026-12-20T10:00:00Z" },
      { key: "zeano", state: "down", detail: "HTTP 502", since: "2026-12-21T11:40:00Z" },
      { key: "guidon", state: "unknown", detail: null, since: null },
    ]);
  });
});
