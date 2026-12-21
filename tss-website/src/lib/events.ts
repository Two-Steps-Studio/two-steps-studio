// Community events from /admin/events. The bot owns the tables
// (e_sport_events, event_participants; /event_join signs people up); the
// panel creates and removes events and queues their announcements.

export interface AdminEvent {
  id: number;
  name: string;
  description: string | null;
  event_date: string;
  max_participants: number | null;
  participants: { user_id: string; username: string | null }[];
}

export interface EventInput {
  name: string;
  description: string | null;
  event_date: string;
  max_participants: number | null;
  channel_id: string | null;
  remind: boolean;
}

const SNOWFLAKE = /^\d{15,20}$/;
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function parseEventInput(body: unknown, now = Date.now()): EventInput | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const name = text(b.name);
  if (!name || name.length > 100) return { error: "Podaj nazwę (max 100 znaków)" };
  const description = text(b.description) || null;
  if (description && description.length > 1000) return { error: "Opis max 1000 znaków" };
  const time = Date.parse(text(b.event_date));
  if (Number.isNaN(time) || time <= now) return { error: "Data eventu musi być w przyszłości" };
  if (time > now + 365 * 24 * 3600_000) return { error: "Event najwyżej rok naprzód" };
  let max: number | null = null;
  if (b.max_participants != null && b.max_participants !== "") {
    max = Number(b.max_participants);
    if (!Number.isInteger(max) || max < 1 || max > 1000) return { error: "Limit miejsc od 1 do 1000" };
  }
  const channel = text(String(b.channel_id ?? ""));
  if (channel && !SNOWFLAKE.test(channel)) return { error: "Nieprawidłowy kanał" };
  return { name, description, event_date: new Date(time).toISOString(), max_participants: max, channel_id: channel || null, remind: b.remind === true };
}

const REMINDER_MS = 3600_000;

/**
 * Announcements for a new event: one now, and one an hour before when asked
 * and there is still an hour to go. <t:..:F> shows each reader their own
 * time zone. event_id lets the panel cancel them when the event is removed.
 */
export function eventAnnouncements(id: number, e: EventInput, now = Date.now()) {
  if (!e.channel_id) return [];
  const time = Date.parse(e.event_date);
  const unix = Math.floor(time / 1000);
  const limit = e.max_participants ? `Miejsc: ${e.max_participants}. ` : "";
  const base = { channel_id: e.channel_id, color: "#1bbdbd", event_id: id };
  const out: { payload: Record<string, unknown>; run_at: string | null }[] = [{
    payload: { ...base, title: `📅 ${e.name}`, description: `${e.description ? `${e.description}\n\n` : ""}<t:${unix}:F> (<t:${unix}:R>)\n${limit}Zapisy: \`/event_join id:${id}\`` },
    run_at: null,
  }];
  if (e.remind && time - REMINDER_MS > now + 60_000) {
    out.push({
      payload: { ...base, title: `⏰ Za godzinę: ${e.name}`, description: `Start <t:${unix}:t>. Zapisy do końca: \`/event_join id:${id}\`` },
      run_at: new Date(time - REMINDER_MS).toISOString(),
    });
  }
  return out;
}
