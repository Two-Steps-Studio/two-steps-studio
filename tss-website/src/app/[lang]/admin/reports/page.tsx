"use client";

import { useEffect, useState } from "react";
import { Bug } from "lucide-react";
import { GAME_REPORT_STATUSES, type AdminGameReport, type GameReportStatus } from "@/lib/game-reports";
import { cn } from "@/lib/utils";

// Internal tool, Polish only like the rest of /admin. Reachable by
// MODERATOR and up; /api/admin/game-reports does the real check.

const STATUS_LABEL: Record<GameReportStatus, string> = {
  new: "Nowe",
  confirmed: "Potwierdzone",
  fixed: "Naprawione",
  closed: "Zamknięte",
};
const KIND_LABEL = { bug: "Błąd", feedback: "Opinia" } as const;
const PLATFORM_LABEL = { pc: "Windows", linux: "Linux", mac: "macOS", android: "Android", ios: "iOS", other: "Inna" } as const;

type Game = { id: string; title_pl: string };
const select = "h-9 rounded-md border border-[var(--border-color)] bg-[var(--card-bg)] px-2 text-sm";

export default function GameReportsPage() {
  const [reports, setReports] = useState<AdminGameReport[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [state, setState] = useState<"loading" | "forbidden" | "missing" | "error" | "ready">("loading");
  const [game, setGame] = useState("");
  const [status, setStatusFilter] = useState<GameReportStatus | "">("new");

  useEffect(() => {
    const params = new URLSearchParams();
    if (game) params.set("project", game);
    if (status) params.set("status", status);
    fetch(`/api/admin/game-reports?${params}`)
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) return setState("forbidden");
        if (!res.ok) return setState("error");
        const data = await res.json();
        if (data.missing) return setState("missing");
        setReports(data.reports);
        setGames(data.games);
        setState("ready");
      })
      .catch(() => setState("error"));
  }, [game, status]);

  const changeStatus = async (report: AdminGameReport, next: GameReportStatus) => {
    const res = await fetch("/api/admin/game-reports", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: report.id, status: next }),
    });
    if (!res.ok) return setState("error");
    setReports((list) => list.map((r) => (r.id === report.id ? { ...r, status: next } : r)));
  };

  if (state === "loading") return null;
  if (state === "forbidden") return <p className="mx-auto mt-20 max-w-md text-center">Ta strona jest dla moderatorów.</p>;

  const gameTitle = new Map(games.map((g) => [g.id, g.title_pl]));

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 p-4 md:p-8">
      <header>
        <h1 className="flex items-center gap-3 text-4xl">
          <Bug className="size-8" aria-hidden /> Zgłoszenia z gier
        </h1>
        <p className="text-muted-foreground">Błędy i opinie graczy ze stron gier i z Discorda, najnowsze na górze.</p>
      </header>
      {state === "missing" ? (
        <p className="glass rounded-[var(--radius-card)] p-6">
          Zgłoszenia jeszcze nie działają: uruchom src/db/rebuild-all.sql w Supabase SQL Editor.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-3">
            <label className="flex items-center gap-2 text-sm">
              Gra
              <select value={game} onChange={(e) => setGame(e.target.value)} className={select}>
                <option value="">Wszystkie</option>
                {games.map((g) => (
                  <option key={g.id} value={g.id}>{g.title_pl}</option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap gap-2">
              {(["", ...GAME_REPORT_STATUSES] as const).map((s) => (
                <button
                  key={s || "all"}
                  type="button"
                  aria-pressed={status === s}
                  onClick={() => setStatusFilter(s)}
                  className={cn(
                    "rounded-full border px-4 py-2 text-sm font-semibold",
                    status === s ? "border-transparent bg-[var(--text)] text-[var(--bg)]" : "border-[var(--border-color)]"
                  )}
                >
                  {s ? STATUS_LABEL[s] : "Wszystkie"}
                </button>
              ))}
            </div>
          </div>
          {state === "error" && <p role="alert" className="text-destructive">Coś poszło nie tak. Odśwież stronę.</p>}
          {reports.length === 0 && <p className="glass rounded-[var(--radius-card)] p-6">Brak zgłoszeń.</p>}
          <ul className="flex flex-col gap-4">
            {reports.map((r) => (
              <li key={r.id} className="glass flex flex-col gap-3 rounded-[var(--radius-card)] p-4">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="rounded-full bg-[var(--surface-hover)] px-2.5 py-0.5 font-semibold">{KIND_LABEL[r.kind]}</span>
                  <span className="font-semibold">{gameTitle.get(r.project_id) ?? "Gra"}</span>
                  <span className="text-muted-foreground">{r.source === "discord" ? "Discord" : "Strona"}</span>
                  <time dateTime={r.created_at} className="text-muted-foreground">
                    {new Date(r.created_at).toLocaleString("pl-PL")}
                  </time>
                </div>
                <p className="whitespace-pre-wrap break-words text-sm">{r.body}</p>
                <p className="text-sm text-muted-foreground">
                  {[
                    r.reporter && `Od: ${r.reporter}`,
                    r.discord_id && `Discord: ${r.discord_id}`,
                    r.version && `Wersja: ${r.version}`,
                    r.platform && `Platforma: ${PLATFORM_LABEL[r.platform]}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {r.screenshot_url && /^https:\/\//.test(r.screenshot_url) && (
                  <a href={r.screenshot_url} target="_blank" rel="noopener noreferrer nofollow" className="text-sm underline">
                    Zrzut ekranu
                  </a>
                )}
                <div className="flex flex-wrap items-center gap-3">
                  <GuidonButton report={r} />
                </div>
                <label className="flex items-center gap-2 text-sm">
                  Status
                  <select
                    value={r.status}
                    onChange={(e) => changeStatus(r, e.target.value as GameReportStatus)}
                    className={select}
                  >
                    {GAME_REPORT_STATUSES.map((s) => (
                      <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                    ))}
                  </select>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

// One click: the report becomes a Backlog task on the Games board in Guidon.
function GuidonButton({ report }: { report: AdminGameReport }) {
  const [state, setState] = useState<{ url?: string; error?: string; busy?: boolean }>({});
  if (report.guidon_task_id && !state.url) return <span className="text-sm text-muted-foreground">Jest zadanie w Guidonie</span>;
  if (state.url) return <a href={state.url} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold underline">Zadanie w Guidonie dodane</a>;
  return (
    <>
      <button
        type="button"
        disabled={state.busy}
        className="rounded-full border border-[var(--border-color)] px-3 py-1 text-sm font-semibold hover:border-[var(--text)]"
        onClick={async () => {
          setState({ busy: true });
          const res = await fetch("/api/admin/guidon", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ report_id: report.id }) });
          const data = await res.json().catch(() => null);
          setState(res.ok ? { url: data?.url } : { error: data?.error || "Nie udało się" });
        }}
      >
        Zadanie w Guidonie
      </button>
      {state.error && <span role="alert" className="text-sm text-destructive">{state.error}</span>}
    </>
  );
}
