// Community posts (migration add-community.sql): shared types and the
// fixed lists the database checks. Pure, so tests and client code can use it.
import type { Island } from "./projects";

export const REACTIONS = [
  { kind: "heart", emoji: "❤️" },
  { kind: "fire", emoji: "🔥" },
  { kind: "star", emoji: "⭐" },
  { kind: "laugh", emoji: "😂" },
] as const;
export type ReactionKind = (typeof REACTIONS)[number]["kind"];

export const REPORT_REASONS = ["spam", "abuse", "nsfw", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export type ReportTarget = "post" | "comment" | "project" | "profile";

export const POST_MAX = 5000;
export const COMMENT_MAX = 2000;

export interface Author {
  id: string;
  handle: string | null;
  username: string | null;
  avatar_url: string | null;
}

export interface PostProject {
  id: string;
  slug: string;
  island: Island;
  title_pl: string;
  title_en: string | null;
}

export interface Post {
  id: string;
  author_id: string;
  project_id: string | null;
  body: string;
  image_url: string | null;
  created_at: string;
  edited_at: string | null;
  hidden_at: string | null;
  author: Author | null;
  project: PostProject | null;
  reactions: Record<ReactionKind, number>;
  mine: ReactionKind[];
  comment_count: number;
}

export interface Comment {
  id: string;
  post_id: string;
  author_id: string;
  body: string;
  created_at: string;
  hidden_at: string | null;
  author: Author | null;
}

export const POST_COLUMNS = "id, author_id, project_id, body, image_url, created_at, edited_at, hidden_at";
export const COMMENT_COLUMNS = "id, post_id, author_id, body, created_at, hidden_at";

export function emptyReactions(): Record<ReactionKind, number> {
  return { heart: 0, fire: 0, star: 0, laugh: 0 };
}

/** Postgres error code the rate-limit triggers raise. */
export const RATE_LIMIT_CODE = "54000";
