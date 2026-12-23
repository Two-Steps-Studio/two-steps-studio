import { describe, expect, it } from "vitest";
import { canManageMeeting, meetingIcs, parseMeeting, parseTeamLinks, splitMeetings, type TeamMeeting } from "./teams";

const NOW = Date.parse("2026-12-10T10:00:00Z");
const meeting = (over: Partial<TeamMeeting>): TeamMeeting => ({
  id: "1", title: "Sprint", agenda: null, starts_at: "2026-12-10T12:00:00Z", duration_min: 60, created_by: "111", ...over,
});

describe("parseMeeting", () => {
  const ok = { title: " Planowanie ", agenda: "", starts_at: "2026-12-11T09:00:00.000Z", duration_min: "30" };
  it("trims and keeps a valid meeting", () => {
    expect(parseMeeting(ok, NOW)).toEqual({ title: "Planowanie", agenda: null, starts_at: ok.starts_at, duration_min: 30 });
  });
  it("refuses a short title, a past start and an odd duration", () => {
    expect(parseMeeting({ ...ok, title: "ab" }, NOW)).toBeNull();
    expect(parseMeeting({ ...ok, starts_at: "2026-12-09T09:00:00Z" }, NOW)).toBeNull();
    expect(parseMeeting({ ...ok, starts_at: "jutro" }, NOW)).toBeNull();
    expect(parseMeeting({ ...ok, duration_min: "17" }, NOW)).toBeNull();
  });
});

describe("splitMeetings", () => {
  it("keeps a running meeting upcoming and orders both lists", () => {
    const running = meeting({ id: "r", starts_at: "2026-12-10T09:30:00Z" });
    const later = meeting({ id: "l", starts_at: "2026-12-12T09:00:00Z" });
    const done = meeting({ id: "d", starts_at: "2026-12-09T09:00:00Z" });
    const { upcoming, past } = splitMeetings([later, done, running], NOW);
    expect(upcoming.map((m) => m.id)).toEqual(["r", "l"]);
    expect(past.map((m) => m.id)).toEqual(["d"]);
  });
});

describe("canManageMeeting", () => {
  it("lets the author and any lead manage a meeting", () => {
    expect(canManageMeeting(meeting({}), "111", "member")).toBe(true);
    expect(canManageMeeting(meeting({}), "222", "member")).toBe(false);
    expect(canManageMeeting(meeting({}), "222", "lead")).toBe(true);
  });

  it("lets staff (ADMIN/OWNER) manage every meeting", () => {
    expect(canManageMeeting(meeting({}), "333", "staff")).toBe(true);
  });
});

describe("parseTeamLinks", () => {
  it("keeps Discord and https links, empties become null", () => {
    expect(parseTeamLinks({ description: " ", discord_url: "https://discord.com/channels/1/2", guidon_url: "" }))
      .toEqual({ description: null, discord_url: "https://discord.com/channels/1/2", guidon_url: null });
  });
  it("refuses a non-Discord voice link and a plain http one", () => {
    expect(parseTeamLinks({ discord_url: "https://evil.example/x" })).toBeNull();
    expect(parseTeamLinks({ guidon_url: "http://useguidon.com" })).toBeNull();
    expect(parseTeamLinks({ guidon_url: "javascript:alert(1)" })).toBeNull();
  });
});

describe("meetingIcs", () => {
  const m = { id: "m1", title: "Plan, sprint; 0.4", agenda: "Menu\nDźwięki", starts_at: "2026-12-24T09:00:00Z", duration_min: 60, created_by: null };
  const ics = meetingIcs(m, "Games", "https://discord.com/channels/1/2", Date.parse("2026-12-23T12:00:00Z"));
  it("has the times in UTC and an alarm 15 minutes before", () => {
    expect(ics).toContain("DTSTART:20261224T090000Z\r\n");
    expect(ics).toContain("DTEND:20261224T100000Z\r\n");
    expect(ics).toContain("TRIGGER:-PT15M");
  });
  it("escapes text and folds long lines", () => {
    expect(ics).toContain("SUMMARY:Games: Plan\\, sprint\\; 0.4");
    expect(ics).toContain("DESCRIPTION:Menu\\nDźwięki");
    const long = meetingIcs({ ...m, agenda: "ż".repeat(100) }, "Games", null);
    expect(long.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
});
