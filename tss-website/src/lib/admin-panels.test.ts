import { describe, expect, it } from "vitest";
import { BOT_STALE_MS, botHealth, matchPanels } from "./admin-panels";

describe("botHealth", () => {
  const now = Date.parse("2026-12-09T12:00:00Z");

  it("is online within three missed ticks", () => {
    expect(botHealth(new Date(now - 60_000).toISOString(), now)).toBe("online");
    expect(botHealth(new Date(now - BOT_STALE_MS).toISOString(), now)).toBe("online");
  });

  it("is stale after that", () => {
    expect(botHealth(new Date(now - BOT_STALE_MS - 1).toISOString(), now)).toBe("stale");
  });

  it("is unknown without a heartbeat", () => {
    expect(botHealth(null, now)).toBe("unknown");
    expect(botHealth("not a date", now)).toBe("unknown");
  });
});

describe("matchPanels", () => {
  it("finds panels without Polish letters, titles first", () => {
    expect(matchPanels("czlonk").map((p) => p.href)).toEqual(["/admin/members"]);
    expect(matchPanels("ekonom")[0].href).toBe("/admin/economy");
    expect(matchPanels("vip").map((p) => p.href)).toContain("/admin/economy");
  });
  it("waits for two letters", () => {
    expect(matchPanels("e")).toEqual([]);
  });
  it("offers actions after panels", () => {
    const hits = matchPanels("ogłoszenie");
    expect(hits[0].kind).toBe("panel");
    expect(hits.filter((h) => h.kind === "action")).toMatchObject([
      { href: "/admin/bot?tab=engagement", description: "Bot Discord" },
      { href: "/admin/recruitment?tab=roles", description: "Rekrutacja" },
    ]);
    expect(matchPanels("event").map((h) => h.kind)).toEqual(["panel", "action"]);
  });
});
