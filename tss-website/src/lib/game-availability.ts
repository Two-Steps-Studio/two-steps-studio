import type { Game } from "@/types/games-records";

/** A game as /admin/games lists it (GET /api/admin/games). */
export interface AdminGame {
  id: number;
  title: string;
  thumbnail_url: string | null;
  status: Game["status"];
  visibility: Game["visibility"];
  /** Address of its page; null until it gets one. */
  slug: string | null;
  /** What players download now. */
  current: { version: string; executable_path: string } | null;
  /** Every version number already used. */
  versions: string[];
}

export type Availability = "live" | "hidden" | "no-build";

/** Can players download it? The same conditions as getProjectGame and releases/current. */
export function availability(game: Pick<AdminGame, "status" | "visibility" | "current">): Availability {
  if (!game.current) return "no-build";
  return game.status === "published" && game.visibility === "public" ? "live" : "hidden";
}

/** "1.2.0" -> "1.2.1", skipping used ones; "" when the last part is no number. */
export function nextVersion(current: string, used: string[]): string {
  const match = /^(.*?)(\d+)$/.exec(current);
  if (!match) return "";
  let last = Number(match[2]) + 1;
  while (used.includes(`${match[1]}${last}`)) last += 1;
  return `${match[1]}${last}`;
}
