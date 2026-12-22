import { describe, expect, it } from "vitest";
import { eventAnnouncements, parseEventInput } from "./events";

const now = Date.parse("2026-12-21T12:00:00Z");
const CH = "123456789012345678";

describe("parseEventInput", () => {
  it("accepts a future event with an optional limit and channel", () => {
    expect(parseEventInput({ name: " Turniej ", event_date: "2026-12-27T19:00:00Z", max_participants: "16", channel_id: CH, remind: true }, now))
      .toEqual({ name: "Turniej", description: null, event_date: "2026-12-27T19:00:00.000Z", max_participants: 16, channel_id: CH, remind: true });
  });
  it("refuses past dates, bad limits and bad channels", () => {
    expect(parseEventInput({ name: "x", event_date: "2026-12-20T19:00:00Z" }, now)).toHaveProperty("error");
    expect(parseEventInput({ name: "x", event_date: "2026-12-27T19:00:00Z", max_participants: 0 }, now)).toHaveProperty("error");
    expect(parseEventInput({ name: "x", event_date: "2026-12-27T19:00:00Z", channel_id: "general" }, now)).toHaveProperty("error");
    expect(parseEventInput({ name: "", event_date: "2026-12-27T19:00:00Z" }, now)).toHaveProperty("error");
  });
});

describe("eventAnnouncements", () => {
  const e = { name: "Turniej", description: null, event_date: "2026-12-27T19:00:00.000Z", max_participants: null, channel_id: CH, remind: true };
  it("announces now and reminds an hour before", () => {
    const out = eventAnnouncements(7, e, now);
    expect(out.map((a) => a.run_at)).toEqual([null, "2026-12-27T18:00:00.000Z"]);
    expect(out[0].payload).toMatchObject({ channel_id: CH, event_id: 7 });
    expect(String(out[0].payload.description)).toContain("/event_join id:7");
  });
  it("skips the reminder when the hour has already started, and everything without a channel", () => {
    expect(eventAnnouncements(7, { ...e, event_date: "2026-12-21T12:30:00.000Z" }, now)).toHaveLength(1);
    expect(eventAnnouncements(7, { ...e, channel_id: null }, now)).toEqual([]);
  });
});
