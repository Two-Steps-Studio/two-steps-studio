import { describe, expect, it } from "vitest";
import { groupReports, type ReportRow } from "./moderation";

const row = (id: number, target: string, reason: ReportRow["reason"], at: string, note: string | null = null): ReportRow => ({
  id, target_type: "post", target_id: target, reason, note, created_at: at,
});

describe("groupReports", () => {
  it("puts the most reported first, then the oldest", () => {
    const queue = groupReports([
      row(1, "a", "spam", "2026-12-08T10:00:00Z"),
      row(2, "b", "abuse", "2026-12-08T09:00:00Z", "obraża ludzi"),
      row(3, "b", "abuse", "2026-12-08T11:00:00Z"),
      row(4, "c", "nsfw", "2026-12-08T08:00:00Z"),
    ]);
    expect(queue.map((q) => q.target_id)).toEqual(["b", "c", "a"]);
    expect(queue[0].reasons).toEqual({ abuse: 2 });
    expect(queue[0].notes).toEqual(["obraża ludzi"]);
    expect(queue[0].first_at).toBe("2026-12-08T09:00:00Z");
  });

  it("keeps different kinds of target apart", () => {
    const queue = groupReports([
      row(1, "x", "spam", "2026-12-08T10:00:00Z"),
      { ...row(2, "x", "spam", "2026-12-08T10:00:00Z"), target_type: "comment" },
    ]);
    expect(queue).toHaveLength(2);
  });
});
