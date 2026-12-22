// The "Studio" part of the /admin pulpit: what the bot's 5-minute checks
// say (studio_status, add-studio-status.sql) plus the latest releases.
// No server imports: the pulpit page renders these types.

export type ServiceKey = "site" | "database" | "zeano" | "guidon";
export type ServiceState = "ok" | "down" | "unknown";

export const SERVICE_LABELS: Record<ServiceKey, string> = {
  site: "Strona",
  database: "Baza danych",
  zeano: "ZEANO",
  guidon: "Guidon",
};

export interface ServiceStatus {
  key: ServiceKey;
  state: ServiceState;
  detail: string | null;
  /** ISO 8601: since when it is up or down. */
  since: string | null;
}

export interface StudioOverview {
  services: ServiceStatus[];
  desktop: { version: string; releasedAt: string } | null;
  plugins: { name: string; version: string; releasedAt: string; downloads: number }[] | null;
  /** Open top-level tasks per team with a Guidon board; null when Guidon is not connected. */
  guidon: { team: string; open: number | null }[] | null;
}

// The bot checks every 5 minutes; three missed checks and the row is old news.
export const STATUS_STALE_MS = 15 * 60_000;

type Row = { key: string; ok: boolean; detail: string | null; since: string; checked_at: string };

/** Every watched service in a fixed order; a missing or stale row is "unknown". */
export function servicesFromRows(rows: Row[], now = Date.now()): ServiceStatus[] {
  return (Object.keys(SERVICE_LABELS) as ServiceKey[]).map((key) => {
    const row = rows.find((r) => r.key === key);
    if (!row) return { key, state: "unknown", detail: null, since: null };
    const fresh = now - Date.parse(row.checked_at) <= STATUS_STALE_MS;
    return {
      key,
      state: fresh ? (row.ok ? "ok" : "down") : "unknown",
      detail: fresh ? row.detail : "bot nie sprawdza",
      since: row.since,
    };
  });
}
