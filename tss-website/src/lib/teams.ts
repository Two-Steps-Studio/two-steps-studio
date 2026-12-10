// Team hub (add-team-hub.sql): the private space of the departments and the
// companies on /team. Shared by the pages, the meeting form, its Server
// Action and /admin/teams; no server imports, so the form can use it.
import type { Island } from "@/lib/navigation";

export type TeamKind = "department" | "company";
export type TeamRole = "lead" | "member";
/** How the viewer is in a team: their membership role, or "staff" for an ADMIN/OWNER outside it. */
export type TeamAccess = TeamRole | "staff";

export interface Team {
  id: string;
  slug: string;
  kind: TeamKind;
  name: string;
  description: string | null;
  island: Island | null;
  discord_url: string | null;
  guidon_url: string | null;
}

export interface TeamMember {
  profile_id: string;
  role: TeamRole;
  username: string | null;
  handle: string | null;
  avatar_url: string | null;
}

export interface TeamMeeting {
  id: string;
  title: string;
  agenda: string | null;
  starts_at: string;
  duration_min: number;
  created_by: string | null;
}

export const TEAM_COLUMNS = "id, slug, kind, name, description, island, discord_url, guidon_url";
export const MEETING_TITLE_MIN = 3;
export const MEETING_TITLE_MAX = 120;
export const MEETING_AGENDA_MAX = 2000;
export const MEETING_DURATIONS = [15, 30, 45, 60, 90, 120] as const;
/** Meetings are shown in the studio's time, whoever is looking. */
export const STUDIO_TIME_ZONE = "Europe/Warsaw";

export type MeetingInput = { title: string; agenda: string | null; starts_at: string; duration_min: number };
export type MeetingResult = "saved" | "invalid" | "signedOut" | "denied" | "error";

/** null when the form is invalid; the browser sends starts_at as an ISO time. */
export function parseMeeting(raw: Record<string, unknown>, now = Date.now()): MeetingInput | null {
  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  const agenda = typeof raw.agenda === "string" ? raw.agenda.trim() : "";
  const startsAt = typeof raw.starts_at === "string" ? Date.parse(raw.starts_at) : NaN;
  const duration = Number(raw.duration_min);
  if (title.length < MEETING_TITLE_MIN || title.length > MEETING_TITLE_MAX) return null;
  if (agenda.length > MEETING_AGENDA_MAX) return null;
  // A minute of slack for the time it took to send the form.
  if (Number.isNaN(startsAt) || startsAt < now - 60_000) return null;
  if (!(MEETING_DURATIONS as readonly number[]).includes(duration)) return null;
  return { title, agenda: agenda || null, starts_at: new Date(startsAt).toISOString(), duration_min: duration };
}

/** Upcoming first; a meeting still running counts as upcoming. */
export function splitMeetings(meetings: TeamMeeting[], now = Date.now()) {
  const ends = (m: TeamMeeting) => Date.parse(m.starts_at) + m.duration_min * 60_000;
  const upcoming = meetings.filter((m) => ends(m) > now).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const past = meetings.filter((m) => ends(m) <= now).sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  return { upcoming, past };
}

export function formatMeetingTime(iso: string, lang: string): string {
  return new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "pl-PL", {
    weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
    timeZone: STUDIO_TIME_ZONE,
  }).format(new Date(iso));
}

/** A lead or staff edits and removes every meeting of the team, a member their own. */
export const canManageMeeting = (m: TeamMeeting, viewerId: string, access: TeamAccess) =>
  access !== "member" || m.created_by === viewerId;

/** A team in /admin/teams, with everyone in it. */
export type AdminTeam = Team & {
  members: { profile_id: string; role: TeamRole; username: string | null; handle: string | null }[];
};

export type TeamLinks = { description: string | null; discord_url: string | null; guidon_url: string | null };

/** The admin form's team fields, as the CHECKs in add-team-hub.sql want them; null when invalid. */
export function parseTeamLinks(raw: Record<string, unknown>): TeamLinks | null {
  const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const description = text(raw.description);
  const discord = text(raw.discord_url);
  const guidon = text(raw.guidon_url);
  if (description.length > 500) return null;
  if (discord && !/^https:\/\/(discord\.com|discord\.gg)\//.test(discord)) return null;
  if (guidon && !/^https:\/\//.test(guidon)) return null;
  return { description: description || null, discord_url: discord || null, guidon_url: guidon || null };
}
