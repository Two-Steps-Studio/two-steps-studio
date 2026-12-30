import type { StudioOverview } from "@/lib/studio-status";
import type { SetupItem } from "@/lib/setup-check";

// The admin panels, in one list shared by the /admin home and the side menu
// every admin page carries. The catalog editors live under /dev (their own
// admin check); the menu is their way in from the panel.
export type AdminPanelIcon =
  | "home" | "bot" | "releases" | "games" | "music" | "podcasts"
  | "inbox" | "recruitment" | "moderation" | "newsletter" | "gameReports" | "teams" | "members" | "tasks" | "apps" | "events" | "economy" | "pipelines" | "pages";

export type AdminPanelGroup = "Kolejki" | "Ludzie" | "Praca" | "Discord" | "Treści";

// In menu order, grouped. lead: also open to a team lead who is not staff,
// scoped to their teams (src/lib/team-access-server.ts). badge: the key of
// AdminBadges that counts what waits there.
export const ADMIN_PANELS: {
  href: string; icon: AdminPanelIcon; title: string; description: string; group: AdminPanelGroup;
  lead?: true; badge?: keyof AdminBadges;
}[] = [
  { href: "/admin", icon: "home", title: "Pulpit", description: "Co czeka na Ciebie i czy bot działa.", group: "Kolejki" },
  { href: "/admin/submissions", icon: "inbox", title: "Zgłoszenia", description: "Propozycje współpracy, pomysły i kontakty biznesowe.", group: "Kolejki", badge: "submissions" },
  { href: "/admin/recruitment", icon: "recruitment", title: "Rekrutacja", description: "Kandydaci od zgłoszenia do przyjęcia i ogłoszenia, kogo szukamy.", group: "Kolejki", lead: true, badge: "recruitment" },
  { href: "/admin/reports", icon: "gameReports", title: "Zgłoszenia z gier", description: "Błędy i opinie graczy ze stron gier i z Discorda.", group: "Kolejki", badge: "gameReports" },
  { href: "/admin/moderation", icon: "moderation", title: "Moderacja", description: "Zgłoszenia ze Społeczności, nieodpowiednie nicki i zdjęcia profilowe.", group: "Kolejki", badge: "moderation" },
  { href: "/admin/members", icon: "members", title: "Członkowie", description: "Ludzie studia, działy i role, zsynchronizowane z Discordem.", group: "Ludzie" },
  { href: "/admin/teams", icon: "teams", title: "Zespoły", description: "Kto jest w którym dziale i firmie, linki do Discorda i Guidona.", group: "Ludzie" },
  { href: "/admin/economy", icon: "economy", title: "Ekonomia", description: "Korekty monet, PLN i VIP z powodem, historią i cofaniem.", group: "Ludzie" },
  { href: "/admin/tasks", icon: "tasks", title: "Zadania", description: "Otwarte zadania działów z Guidona, dodawanie i przesuwanie.", group: "Praca", lead: true },
  { href: "/admin/events", icon: "events", title: "Eventy", description: "Eventy społeczności z ogłoszeniem i przypomnieniem na Discordzie.", group: "Praca" },
  { href: "/admin/releases", icon: "apps", title: "Wydania aplikacji", description: "Aplikacja desktopowa i wtyczki audio: budowanie i publikacja.", group: "Praca" },
  { href: "/admin/pipelines", icon: "pipelines", title: "Pipeline'y", description: "Automaty GitHuba wszystkich repo: stan, uruchamianie, zmiany i ulepszenia.", group: "Praca" },
  { href: "/admin/games", icon: "releases", title: "Wrzucanie gier", description: "Nowa gra albo nowa wersja, prosto z folderu z Unity.", group: "Praca" },
  { href: "/admin/bot", icon: "bot", title: "Bot Discord", description: "Ustawienia, userzy, logi, giveaway i tickety.", group: "Discord", badge: "tickets" },
  { href: "/admin/newsletter", icon: "newsletter", title: "Newsletter", description: "Wysyłka wpisu z Journala do zapisanych.", group: "Discord" },
  { href: "/admin/pages", icon: "pages", title: "Strony projektów", description: "Opisy projektów na wyspach, ukrywanie i usuwanie stron.", group: "Treści" },
  { href: "/dev/games", icon: "games", title: "Katalog gier", description: "Gry, opisy, zrzuty i wymagania.", group: "Treści" },
  { href: "/dev/music", icon: "music", title: "Muzyka", description: "Utwory, pliki audio, okładki, albumy.", group: "Treści" },
  { href: "/dev/podcasts", icon: "podcasts", title: "Podcasty", description: "Serie i odcinki podcastów.", group: "Treści" },
];

/** What waits in each queue, for the numbers in the menu (/api/admin/badges). */
export interface AdminBadges {
  submissions: number;
  recruitment: number;
  gameReports: number;
  moderation: number;
  tickets: number;
}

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
  setup: SetupItem[];
  submissionsNew: number;
  gameReportsNew: number;
  recruitmentPending: number;
  reportsOpen: number;
  ticketsOpen: number;
  botCommandsFailed: number;
  bot: { health: BotHealth; recordedAt: string | null; members: number; online: number };
};

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/ł/g, "l");

// Things to do, not places: Ctrl+K in /admin offers them next to panels.
export const ADMIN_ACTIONS: { title: string; keywords: string; href: string }[] = [
  { title: "Nowe ogłoszenie na Discordzie", keywords: "ogloszenie wiadomosc kanal zaplanuj", href: "/admin/bot?tab=engagement" },
  { title: "Ostrzeż, wycisz albo zbanuj", keywords: "moderacja warn timeout ban kara", href: "/admin/bot?tab=engagement" },
  { title: "Zmień komuś nick albo usuń profilowe", keywords: "moderacja nick avatar awatar zdjecie nieodpowiednie", href: "/admin/moderation" },
  { title: "Nowy event", keywords: "event turniej zapisy", href: "/admin/events" },
  { title: "Korekta monet, PLN albo VIP", keywords: "ekonomia monety kasa pln vip korekta nagroda", href: "/admin/economy" },
  { title: "Nowe ogłoszenie rekrutacyjne", keywords: "rekrutacja rola szukamy kandydat praca", href: "/admin/recruitment?tab=roles" },
  { title: "Nowe zadanie w Guidonie", keywords: "zadanie task guidon tablica", href: "/admin/tasks" },
  { title: "Popraw opis albo usuń stronę projektu", keywords: "projekt gra opis tytul duplikat ukryj wyspa nowa strona", href: "/admin/pages" },
  { title: "Wrzuć nową grę", keywords: "gra build unity zip upload dodaj wydanie", href: "/admin/games/new" },
  { title: "Wrzuć nową wersję gry", keywords: "gra build unity zip upload aktualizacja wydanie", href: "/admin/games" },
  { title: "Dziennik zmian", keywords: "historia kto zmienil audit log", href: "/admin/bot?tab=audit" },
];

/** Ctrl+K in /admin: panels (title matches first), then actions. */
export function matchPanels(query: string, limit = 5) {
  const q = fold(query.trim());
  if (q.length < 2) return [];
  const byTitle = ADMIN_PANELS.filter((p) => fold(p.title).includes(q));
  const byText = ADMIN_PANELS.filter((p) => !byTitle.includes(p) && fold(p.description).includes(q));
  const actions = ADMIN_ACTIONS.filter((a) => fold(`${a.title} ${a.keywords}`).includes(q))
    .map((a) => ({ kind: "action" as const, title: a.title, description: ADMIN_PANELS.find((p) => p.href === a.href.split("?")[0])?.title ?? "", href: a.href }));
  const panels = [...byTitle, ...byText].map((p) => ({ kind: "panel" as const, title: p.title, description: p.description, href: p.href }));
  return [...panels, ...actions].slice(0, limit);
}
