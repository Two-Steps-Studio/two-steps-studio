// What the /admin/bot panel may queue for the bot (bot_commands table, the
// bot polls it every 60s). Kept apart from the route so the rules are
// testable; the bot re-checks what only it can (role order, channel kind).

export const BOT_COMMAND_TYPES = [
  "giveaway_start", "ticket_panel", "announcement",
  "mod_warn", "mod_timeout", "mod_ban", "mod_unban",
] as const;
export type BotCommandType = (typeof BOT_COMMAND_TYPES)[number];

// The panel queues these two itself (/admin/members), never through parseBotCommand.
export const BOT_COMMAND_LABELS: Record<BotCommandType | "member_sync" | "role_mapping_sync", string> = {
  member_sync: "Role członków",
  role_mapping_sync: "Połączenie roli Discorda",
  giveaway_start: "Giveaway",
  ticket_panel: "Panel ticketów",
  announcement: "Ogłoszenie",
  mod_warn: "Ostrzeżenie",
  mod_timeout: "Wyciszenie",
  mod_ban: "Ban",
  mod_unban: "Odbanowanie",
};

const SNOWFLAKE = /^\d{15,20}$/;
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const MAX_TIMEOUT_MINUTES = 28 * 24 * 60; // Discord's own limit

type Parsed = { type: BotCommandType; payload: Record<string, unknown> } | { error: string };

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const isType = (v: unknown): v is BotCommandType => (BOT_COMMAND_TYPES as readonly unknown[]).includes(v);

export function parseBotCommand(body: unknown): Parsed {
  const { type, payload: raw } = (body ?? {}) as { type?: unknown; payload?: unknown };
  if (!isType(type)) return { error: "Nieobsługiwany typ polecenia" };
  const p = (raw ?? {}) as Record<string, unknown>;

  if (type.startsWith("mod_")) {
    const userId = text(p.user_id);
    if (!SNOWFLAKE.test(userId)) return { error: "Nieprawidłowe ID użytkownika Discord" };
    const reason = text(p.reason);
    if (!reason || reason.length > 500) return { error: "Podaj powód (max 500 znaków)" };
    if (type !== "mod_timeout") return { type, payload: { user_id: userId, reason } };
    const minutes = Number(p.minutes);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_TIMEOUT_MINUTES) {
      return { error: "Wyciszenie od 1 minuty do 28 dni" };
    }
    return { type, payload: { user_id: userId, reason, minutes } };
  }

  const channelId = text(String(p.channel_id ?? ""));
  if (!SNOWFLAKE.test(channelId)) return { error: "Nieprawidłowe ID kanału" };

  if (type === "ticket_panel") return { type, payload: { channel_id: channelId } };

  if (type === "announcement") {
    const title = text(p.title);
    const description = text(p.description);
    const color = text(p.color) || "#1bbdbd";
    if (title.length > 256) return { error: "Tytuł max 256 znaków" };
    if (!description || description.length > 4000) return { error: "Podaj treść (max 4000 znaków)" };
    if (!HEX_COLOR.test(color)) return { error: "Kolor w formacie #rrggbb" };
    return { type, payload: { channel_id: channelId, title, description, color: color.toLowerCase() } };
  }

  const prize = text(p.prize);
  if (!prize || prize.length > 200) return { error: "Podaj nagrodę (max 200 znaków)" };
  const winnerCount = Number(p.winner_count) || 1;
  const minutes = Number(p.minutes) || 0;
  if (winnerCount < 1 || winnerCount > 20) return { error: "Liczba zwycięzców musi być między 1 a 20" };
  if (minutes < 1 || minutes > 60 * 24 * 30) return { error: "Czas trwania musi być między 1 minutą a 30 dniami" };
  return { type, payload: { channel_id: channelId, prize, winner_count: winnerCount, minutes } };
}

const MAX_SCHEDULE_MS = 60 * 24 * 60 * 60 * 1000;

/**
 * When a queued announcement goes out: empty = right away, otherwise an ISO
 * time from now up to 60 days ahead. The bot checks every minute, so a time
 * a minute in the past (the form's own clock) still means "now".
 */
export function parseRunAt(value: unknown, now = Date.now()): { runAt: string | null } | { error: string } {
  if (value == null || value === "") return { runAt: null };
  const time = typeof value === "string" ? Date.parse(value) : NaN;
  if (Number.isNaN(time)) return { error: "Nieprawidłowa data wysyłki" };
  if (time < now - 60_000) return { error: "Data wysyłki jest w przeszłości" };
  if (time > now + MAX_SCHEDULE_MS) return { error: "Wysyłkę można zaplanować najwyżej 60 dni naprzód" };
  return { runAt: time <= now ? null : new Date(time).toISOString() };
}
