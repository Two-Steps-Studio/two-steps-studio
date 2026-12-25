"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink, KanbanSquare } from "lucide-react";
import { AdminHeader, AdminState } from "@/components/admin/AdminPage";
import Link from "@/components/locale-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { GuidonColumn, GuidonTask } from "@/lib/guidon";

// Internal tool, Polish only like the rest of /admin. Each team's open
// tasks from Guidon; the board itself (subtasks, roadmap, context) stays in
// Guidon. /api/admin/guidon holds the key and does the admin check.

type Data = {
  configured: boolean;
  teams: { id: string; name: string; projectId: string | null }[];
  team?: string | null;
  board?: { url: string; columns: GuidonColumn[]; groups: { column: GuidonColumn; tasks: GuidonTask[] }[] } | null;
  error?: string;
};

const select = "h-9 rounded-md border border-[var(--border-color)] bg-[var(--card-bg)] px-2 text-sm";

export default function AdminTasksPage() {
  const [data, setData] = useState<Data | null>(null);
  const [state, setState] = useState<"loading" | "forbidden" | "error" | "ready">("loading");
  // ?team= from the team hub's "Manage in the panel" link.
  const [team, setTeam] = useState(() => (typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("team") ?? ""));
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);

  const load = useCallback((teamId: string) => {
    fetch(`/api/admin/guidon${teamId ? `?team=${teamId}` : ""}`)
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) return setState("forbidden");
        const body = await res.json().catch(() => ({ error: "Guidon nie odpowiada" }));
        setData((prev) => (res.ok ? body : { ...(prev ?? { configured: true, teams: [] }), board: null, error: body.error }));
        setState("ready");
      })
      .catch(() => setState("error"));
  }, []);
  useEffect(() => load(team), [load, team]);

  if (state !== "ready" || !data) {
    return <AdminState state={state === "ready" ? "loading" : state} forbidden="Ta strona jest dla administratorów i szefów działów." retry={() => load(team)} />;
  }

  const send = async (method: string, body: unknown, ok: string) => {
    setBusy(true);
    const res = await fetch("/api/admin/guidon", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const out = await res?.json().catch(() => null);
    setBusy(false);
    setNote(res?.ok ? { text: ok, error: false } : { text: out?.error || "Nie udało się.", error: true });
    if (res?.ok) load(data.team ?? "");
    return !!res?.ok;
  };

  return (
    <div className="flex max-w-5xl flex-col gap-6 pb-12">
      <AdminHeader icon={KanbanSquare} title="Zadania">
        Otwarte zadania działów z Guidona. Szczegóły, podzadania i roadmapa zostają w Guidonie.
      </AdminHeader>

      {!data.configured ? (
        <p className="glass rounded-[var(--radius-card)] p-6">
          Guidon nie jest podłączony: w .env.production strony ustaw GUIDON_URL i GUIDON_API_KEY (klucz z Guidona z uprawnieniami tasks:read, tasks:write, tasks:status).
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <select value={data.team ?? ""} onChange={(e) => setTeam(e.target.value)} className={select} aria-label="Dział">
              {data.teams.map((t) => (
                <option key={t.id} value={t.id} disabled={!t.projectId}>{t.name}{t.projectId ? "" : " (bez tablicy)"}</option>
              ))}
            </select>
            {data.board && (
              <a href={data.board.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-sm underline">
                Tablica w Guidonie <ExternalLink className="size-3.5" aria-hidden />
              </a>
            )}
          </div>
          {note && <p role={note.error ? "alert" : "status"} className={note.error ? "text-sm text-destructive" : "text-sm"}>{note.text}</p>}
          {data.error && <p role="alert" className="text-sm text-destructive">{data.error}</p>}

          {!data.board ? (
            <p className="glass rounded-[var(--radius-card)] p-6">
              Żaden dział nie ma jeszcze tablicy. Wklej link do projektu z Guidona w <Link href="/admin/teams" className="underline">Zespołach</Link>.
            </p>
          ) : (
            <>
              <form
                className="flex flex-wrap gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await send("POST", { team_id: data.team, title }, "Dodane do Guidona.")) setTitle("");
                }}
              >
                <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required placeholder="Nowe zadanie" className="w-full sm:w-80" aria-label="Tytuł zadania" />
                <Button type="submit" size="sm" disabled={busy}>Dodaj</Button>
              </form>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {data.board.groups.map(({ column, tasks }) => (
                  <section key={column.status} aria-label={column.label} className="glass flex flex-col gap-2 rounded-[var(--radius-card)] p-4">
                    <h2 className="flex items-baseline justify-between text-lg">
                      {column.label} <span className="text-sm tabular-nums text-muted-foreground">{tasks.length}</span>
                    </h2>
                    {tasks.length === 0 && <p className="text-sm text-muted-foreground">Pusto.</p>}
                    <ul className="flex flex-col gap-2">
                      {tasks.map((t) => (
                        <li key={t.id} className="flex flex-col gap-1 border-b border-[var(--border-color)] pb-2 text-sm">
                          <span className="font-semibold">{t.title}</span>
                          <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                            {t.due_date && <span>termin {new Date(t.due_date).toLocaleDateString("pl-PL")}</span>}
                            <select
                              value={t.status}
                              aria-label={`Przenieś: ${t.title}`}
                              className="h-7 rounded border border-[var(--border-color)] bg-[var(--card-bg)] px-1 text-xs"
                              onChange={(e) => send("PATCH", { task_id: t.id, team_id: data.team, status: e.target.value }, "Przeniesione.")}
                            >
                              {data.board!.columns.map((c) => <option key={c.status} value={c.status}>{c.label}</option>)}
                            </select>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
