// Moderation queue (add-community.sql reports): pure helpers shared by the
// /api/moderation route and its tests.
import type { ReportReason, ReportTarget } from "./community";

export interface ReportRow {
  id: number;
  target_type: ReportTarget;
  target_id: string;
  reason: ReportReason;
  note: string | null;
  created_at: string;
}

export interface QueueItem {
  target_type: ReportTarget;
  target_id: string;
  report_ids: number[];
  reasons: Partial<Record<ReportReason, number>>;
  notes: string[];
  first_at: string;
  /** Filled in by the route: what was reported, as the moderator sees it. */
  preview?: { text: string; author_id: string | null; hidden: boolean; href: string | null } | null;
}

/** One queue entry per reported thing, most reported first, then oldest first. */
export function groupReports(rows: ReportRow[]): QueueItem[] {
  const byTarget = new Map<string, QueueItem>();
  for (const r of rows) {
    const key = `${r.target_type}:${r.target_id}`;
    let item = byTarget.get(key);
    if (!item) {
      item = { target_type: r.target_type, target_id: r.target_id, report_ids: [], reasons: {}, notes: [], first_at: r.created_at };
      byTarget.set(key, item);
    }
    item.report_ids.push(r.id);
    item.reasons[r.reason] = (item.reasons[r.reason] ?? 0) + 1;
    if (r.note) item.notes.push(r.note);
    if (r.created_at < item.first_at) item.first_at = r.created_at;
  }
  return [...byTarget.values()].sort(
    (a, b) => b.report_ids.length - a.report_ids.length || a.first_at.localeCompare(b.first_at)
  );
}

export const MODERATION_ACTIONS = ["hide", "restore", "dismiss"] as const;
export type ModerationAction = (typeof MODERATION_ACTIONS)[number];

/** Only posts and comments can be hidden here; projects and profiles get a decision on their report. */
export function isHideable(type: ReportTarget): type is "post" | "comment" {
  return type === "post" || type === "comment";
}
