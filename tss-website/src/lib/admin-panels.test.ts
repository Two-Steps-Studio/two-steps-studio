import { describe, expect, it } from "vitest";
import { BOT_STALE_MS, botHealth } from "./admin-panels";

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
