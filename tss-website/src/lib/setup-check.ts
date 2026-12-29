// "Do ustawienia" on the /admin home: what a panel needs and does not have
// yet, in the words of what to do. Empty when everything is in place.
// No server imports: the page renders these items.

export interface SetupItem {
  key: string;
  what: string; // what does not work yet
  fix: string; // what to do; `names` in backticks render as code
  href?: string;
}

/** Tables (or columns) a migration adds, probed by the server. */
export type SetupProbes = Record<"memberSync" | "studioStatus" | "scheduled" | "economy" | "guidonLinks" | "recruitment", boolean>;

const SQL_FIX = "Wklej `tss-website/src/db/rebuild-all.sql` w Supabase SQL Editor (można wiele razy).";

export function setupItems(probes: SetupProbes, env: Record<string, string | undefined>): SetupItem[] {
  const items: SetupItem[] = [];
  const missingSql = [
    !probes.memberSync && "synchronizacja ról z Discordem",
    !probes.studioStatus && "stan usług na pulpicie",
    !probes.scheduled && "ogłoszenia z datą",
    !probes.economy && "korekty ekonomii",
    !probes.guidonLinks && "zadania ze zgłoszeń z gier",
    !probes.recruitment && "ogłoszenia i etapy rekrutacji",
  ].filter((x): x is string => !!x);
  if (missingSql.length) items.push({ key: "sql", what: `Baza nie ma jeszcze: ${missingSql.join(", ")}.`, fix: SQL_FIX });
  if (!env.GUIDON_URL || !env.GUIDON_API_KEY) {
    items.push({ key: "guidon", what: "Zadania z Guidona nie działają.", fix: "Ustaw `GUIDON_URL` i `GUIDON_API_KEY` w `.env.production` strony (klucz z uprawnieniami tasks:read, tasks:write, tasks:status).", href: "/admin/tasks" });
  }
  if (!env.GITHUB_RELEASES_TOKEN) {
    items.push({ key: "releases", what: "Wydania aplikacji nie wystartują z panelu.", fix: "Ustaw `GITHUB_RELEASES_TOKEN` w `.env.production` strony (Actions i Contents: Read and write).", href: "/admin/releases" });
  }
  if (!env.GITHUB_PIPELINES_TOKEN) {
    items.push({ key: "pipelines", what: "Panel nie widzi pipeline'ów.", fix: "Ustaw `GITHUB_PIPELINES_TOKEN` w `.env.production` strony (opis w `.env.example`).", href: "/admin/pipelines" });
  }
  if (!env.PLUGINS_REPO || !env.GITHUB_PLUGINS_TOKEN) {
    items.push({ key: "plugins", what: "Strona nie pokazuje wtyczek audio.", fix: "Ustaw `PLUGINS_REPO` i `GITHUB_PLUGINS_TOKEN` w `.env.production` strony." });
  }
  return items;
}
