import { describe, expect, it } from "vitest";
import { parseBotCommand, parseRunAt } from "./bot-commands";

const CH = "123456789012345678";
const USER = "987654321098765432";

describe("parseBotCommand", () => {
  it("refuses unknown types", () => {
    expect(parseBotCommand({ type: "mod_nuke" })).toEqual({ error: "Nieobsługiwany typ polecenia" });
    expect(parseBotCommand(null)).toHaveProperty("error");
  });

  it("builds an announcement with a default colour", () => {
    expect(parseBotCommand({ type: "announcement", payload: { channel_id: CH, title: " Hej ", description: "Treść" } }))
      .toEqual({ type: "announcement", payload: { channel_id: CH, title: "Hej", description: "Treść", color: "#1bbdbd" } });
  });

  it("refuses an announcement without text or with a bad colour", () => {
    expect(parseBotCommand({ type: "announcement", payload: { channel_id: CH, description: " " } })).toHaveProperty("error");
    expect(parseBotCommand({ type: "announcement", payload: { channel_id: CH, description: "x", color: "red" } })).toHaveProperty("error");
    expect(parseBotCommand({ type: "announcement", payload: { channel_id: "abc", description: "x" } })).toHaveProperty("error");
  });

  it("needs a user id and a reason for moderation", () => {
    expect(parseBotCommand({ type: "mod_ban", payload: { user_id: USER, reason: "spam" } }))
      .toEqual({ type: "mod_ban", payload: { user_id: USER, reason: "spam" } });
    expect(parseBotCommand({ type: "mod_warn", payload: { user_id: USER, reason: "" } })).toHaveProperty("error");
    expect(parseBotCommand({ type: "mod_unban", payload: { user_id: "@kenic", reason: "x" } })).toHaveProperty("error");
  });

  it("keeps a timeout within Discord's 28 days", () => {
    expect(parseBotCommand({ type: "mod_timeout", payload: { user_id: USER, reason: "x", minutes: 60 } }))
      .toEqual({ type: "mod_timeout", payload: { user_id: USER, reason: "x", minutes: 60 } });
    expect(parseBotCommand({ type: "mod_timeout", payload: { user_id: USER, reason: "x", minutes: 28 * 24 * 60 + 1 } })).toHaveProperty("error");
    expect(parseBotCommand({ type: "mod_timeout", payload: { user_id: USER, reason: "x" } })).toHaveProperty("error");
  });

  it("still validates giveaways", () => {
    expect(parseBotCommand({ type: "giveaway_start", payload: { channel_id: CH, prize: "Gra", minutes: 10 } }))
      .toEqual({ type: "giveaway_start", payload: { channel_id: CH, prize: "Gra", winner_count: 1, minutes: 10 } });
    expect(parseBotCommand({ type: "giveaway_start", payload: { channel_id: CH, prize: "Gra", minutes: 0 } })).toHaveProperty("error");
  });
});

describe("parseRunAt", () => {
  const now = Date.parse("2026-12-21T12:00:00Z");
  it("sends right away when empty or just past", () => {
    expect(parseRunAt("", now)).toEqual({ runAt: null });
    expect(parseRunAt(undefined, now)).toEqual({ runAt: null });
    expect(parseRunAt("2026-12-21T11:59:30Z", now)).toEqual({ runAt: null });
  });
  it("schedules up to 60 days ahead", () => {
    expect(parseRunAt("2026-12-24T18:00:00+01:00", now)).toEqual({ runAt: "2026-12-24T17:00:00.000Z" });
    expect(parseRunAt("2027-03-01T12:00:00Z", now)).toHaveProperty("error");
    expect(parseRunAt("2026-12-20T12:00:00Z", now)).toHaveProperty("error");
    expect(parseRunAt("jutro", now)).toHaveProperty("error");
  });
});
