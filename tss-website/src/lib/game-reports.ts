// Game reports (add-game-reports.sql): bug reports and feedback on games,
// from the game page and the Discord bot. Shared by the form, the Server
// Action and the admin queue; no server imports, so the form can use it.

export const GAME_REPORT_KINDS = ["bug", "feedback"] as const;
export type GameReportKind = (typeof GAME_REPORT_KINDS)[number];

export const GAME_REPORT_PLATFORMS = ["pc", "linux", "mac", "android", "ios", "other"] as const;
export type GameReportPlatform = (typeof GAME_REPORT_PLATFORMS)[number];

export const GAME_REPORT_STATUSES = ["new", "confirmed", "fixed", "closed"] as const;
export type GameReportStatus = (typeof GAME_REPORT_STATUSES)[number];

export const GAME_REPORT_BODY_MIN = 10;
export const GAME_REPORT_BODY_MAX = 2000;
export const GAME_REPORT_VERSION_MAX = 50;

export interface GameReport {
  id: string;
  project_id: string;
  kind: GameReportKind;
  body: string;
  version: string | null;
  platform: GameReportPlatform | null;
  screenshot_url: string | null;
  source: "web" | "discord";
  status: GameReportStatus;
  created_at: string;
}

/** A report in the staff queue: who sent it, as a name when known. */
export type AdminGameReport = GameReport & { discord_id: string | null; reporter: string | null; guidon_task_id?: string | null };

/** What the game page form sends, checked before it reaches the database. */
export type GameReportInput = {
  kind: GameReportKind;
  body: string;
  version: string | null;
  platform: GameReportPlatform | null;
};

const includes = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === "string" && (list as readonly string[]).includes(v);

/** null when the form is invalid (the inputs already block that in the browser). */
export function parseGameReport(raw: Record<string, unknown>): GameReportInput | null {
  const body = typeof raw.body === "string" ? raw.body.trim() : "";
  const version = typeof raw.version === "string" ? raw.version.trim() : "";
  const platform = raw.platform || null;
  if (!includes(GAME_REPORT_KINDS, raw.kind)) return null;
  if (body.length < GAME_REPORT_BODY_MIN || body.length > GAME_REPORT_BODY_MAX) return null;
  if (version.length > GAME_REPORT_VERSION_MAX) return null;
  if (platform !== null && !includes(GAME_REPORT_PLATFORMS, platform)) return null;
  return { kind: raw.kind, body, version: version || null, platform };
}

/** The table is not there yet (migration not run): 42P01 from Postgres, PGRST205 from the API. */
export function isMissingTable(error: { code?: string } | null | undefined): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

export type GameReportResult = "sent" | "invalid" | "signedOut" | "rateLimited" | "needDiscord" | "unavailable" | "error";

/** Result of a failed insert, for the message the player sees. */
export function insertErrorResult(error: { code?: string }): GameReportResult {
  if (isMissingTable(error)) return "unavailable";
  if (error.code === "54000") return "rateLimited";
  if (error.code === "42501") return "needDiscord";
  return "error";
}
