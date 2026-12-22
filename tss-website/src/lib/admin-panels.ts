import type { StudioOverview } from "@/lib/studio-status";

// The admin panels, in one list shared by the /admin home and the side menu
// every admin page carries. The catalog editors live under /dev (their own
// admin check); the menu is their way in from the panel.
export type AdminPanelIcon =
  | "home" | "bot" | "releases" | "games" | "music" | "podcasts"
  | "inbox" | "moderation" | "newsletter" | "gameReports" | "teams" | "members" | "tasks" | "apps" | "events" | "economy";

// lead: also open to a team lead who is not staff, scoped to their teams
// (src/lib/team-access-server.ts).
export const ADMIN_PANELS: { href: string; icon: AdminPanelIcon; title: string; description: string; lead?: true }[] = [
  { href: "/admin", icon: "home", title: "Pulpit", description: "Co czeka na Ciebie i czy bot działa." },
  { href: "/admin/submissions", icon: "inbox", title: "Zgłoszenia", description: "Współpraca i rekrutacja w jednej kolejce." },
  { href: "/admin/reports", icon: "gameReports", title: "Zgłoszenia z gier", description: "Błędy i opinie graczy ze stron gier i z Discorda." },
  { href: "/admin/moderation", icon: "moderation", title: "Moderacja", description: "Zgłoszenia wpisów i komentarzy ze Społeczności." },
  { href: "/admin/members", icon: "members", title: "Członkowie", description: "Ludzie studia, działy i role, zsynchronizowane z Discordem." },
  { href: "/admin/tasks", icon: "tasks", title: "Zadania", description: "Otwarte zadania działów z Guidona, dodawanie i przesuwanie.", lead: true },
  { href: "/admin/teams", icon: "teams", title: "Zespoły", description: "Kto jest w którym dziale i firmie, linki do Discorda i Guidona." },
  { href: "/admin/events", icon: "events", title: "Eventy", description: "Eventy społeczności z ogłoszeniem i przypomnieniem na Discordzie." },
  { href: "/admin/economy", icon: "economy", title: "Ekonomia", description: "Korekty monet, PLN i VIP z powodem, historią i cofaniem." },
  { href: "/admin/bot", icon: "bot", title: "Bot Discord", description: "Ustawienia, userzy, logi, giveaway i tickety." },
  { href: "/admin/newsletter", icon: "newsletter", title: "Newsletter", description: "Wysyłka wpisu z Journala do zapisanych." },
  { href: "/admin/games", icon: "releases", title: "Wydania gier", description: "Buildy i wydania do pobrania." },
  { href: "/admin/releases", icon: "apps", title: "Wydania aplikacji", description: "Aplikacja desktopowa i wtyczki audio: budowanie i publikacja." },
  { href: "/dev/games", icon: "games", title: "Katalog gier", description: "Gry, opisy, zrzuty i wymagania." },
  { href: "/dev/music", icon: "music", title: "Muzyka", description: "Utwory, pliki audio, okładki, albumy." },
  { href: "/dev/podcasts", icon: "podcasts", title: "Podcasty", description: "Serie i odcinki podcastów." },
];

// The bot upserts discord_stats every 60s, so that row's recorded_at is its
// heartbeat. Three missed ticks means it is down (or lost the database).
export const BOT_STALE_MS = 3 * 60_000;

export type BotHealth = "online" | "stale" | "unknown";

export function botHealth(recordedAt: string | null | undefined, now = Date.now()): BotHealth {
  const at = recordedAt ? Date.parse(recordedAt) : NaN;
  if (Number.isNaN(at)) return "unknown";
  return now - at <= BOT_STALE_MS ? "online" : "stale";
}

export type AdminOverview = {
  studio: StudioOverview;
  submissionsNew: number;
  recruitmentPending: number;
  reportsOpen: number;
  ticketsOpen: number;
  botCommandsFailed: number;
  bot: { health: BotHealth; recordedAt: string | null; members: number; online: number };
};

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/ł/g, "l");

/** Panels whose title or description matches a Ctrl+K query, title matches first. */
export function matchPanels(query: string, limit = 4) {
  const q = fold(query.trim());
  if (q.length < 2) return [];
  const byTitle = ADMIN_PANELS.filter((p) => fold(p.title).includes(q));
  const byText = ADMIN_PANELS.filter((p) => !byTitle.includes(p) && fold(p.description).includes(q));
  return [...byTitle, ...byText].slice(0, limit);
}
