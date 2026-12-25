"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Lock, Workflow } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { PipelineRow, type PipelineAction } from "@/components/admin/pipelines/PipelineRow";
import { SiteStatus } from "@/components/admin/pipelines/SiteStatus";
import { WorkflowEditor } from "@/components/admin/pipelines/WorkflowEditor";
import { needsFix, runState, type Pipeline, type PipelineRepo, type SiteVersion } from "@/lib/pipelines";

// Internal tool, Polish only like the rest of /admin. GitHub runs the
// pipelines; here the Owner watches, starts and changes them.

type Data = { configured: boolean; canChange: boolean; repos: PipelineRepo[]; site?: SiteVersion | null; error?: string };
type Pending = { repo: string; pipeline: Pipeline; action: PipelineAction; run?: number };

const FILTERS = { all: "Wszystkie", fix: "Do naprawy", setup: "Do ustawienia", improve: "Do ulepszenia" } as const;
type Filter = keyof typeof FILTERS;
const MATCHES: Record<Filter, (p: Pipeline) => boolean> = {
  all: () => true,
  fix: needsFix,
  setup: (p) => p.enabled && p.setup !== null,
  improve: (p) => p.tips > 0,
};
const matches = (filter: Filter, p: Pipeline) => MATCHES[filter](p);
const DONE: Record<PipelineAction, string> = { run: "Uruchomiony", rerun: "Ponowione", cancel: "Zatrzymany", enable: "Włączony", disable: "Wyłączony" };

export default function AdminPipelinesPage() {
  const [data, setData] = useState<Data | null>(null);
  const [state, setState] = useState<"loading" | "forbidden" | "ready">("loading");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<{ repo: PipelineRepo; path: string | null } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);

  const load = useCallback(() => {
    fetch("/api/admin/pipelines")
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) return setState("forbidden");
        const out = await res.json();
        setState("ready");
        if (res.ok) setData(out);
        else setNote({ text: out.error || "Nie udało się wczytać pipeline'ów.", error: true });
      })
      .catch(() => { setState("ready"); setNote({ text: "Nie udało się wczytać pipeline'ów.", error: true }); });
  }, []);
  useEffect(load, [load]);

  // Follow a run to its end without reloading the page.
  const running = !!data?.repos.some((r) => r.pipelines.some((p) => runState(p.runs[0]) === "running"));
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => { if (!document.hidden) load(); }, 30_000);
    return () => clearInterval(timer);
  }, [running, load]);

  if (state === "forbidden") return <p className="mx-auto mt-20 max-w-md text-center">Ta strona jest dla administratorów.</p>;

  const act = async ({ repo, pipeline, action, run }: Pending) => {
    setBusy(true);
    const res = await fetch("/api/admin/pipelines", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, repo, pipeline: pipeline.id, run }),
    }).catch(() => null);
    const out = await res?.json().catch(() => null);
    setBusy(false);
    setNote(res?.ok ? { text: `${DONE[action]}: ${pipeline.name}.`, error: false } : { text: out?.error || "Nie udało się.", error: true });
    // GitHub needs a moment before a new run shows up in its list.
    if (res?.ok) setTimeout(load, 4000);
  };
  // Starting or stopping can publish something or leave it unchecked.
  const ask = (p: Pending) => (p.action === "run" || p.action === "disable" ? setPending(p) : act(p));

  const all = data?.repos.flatMap((r) => r.pipelines) ?? [];
  const shown = (data?.repos ?? [])
    .map((repo) => ({ repo, list: repo.pipelines.filter((p) => matches(filter, p)) }))
    .filter(({ repo, list }) => list.length > 0 || (filter === "all") || (filter === "improve" && repo.readable && !repo.pipelines.length));

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 p-4 md:p-8">
      <header>
        <h1 className="flex items-center gap-3 text-4xl"><Workflow className="size-8" aria-hidden /> Pipeline&apos;y</h1>
        <p className="text-muted-foreground">Testy, budowanie i wydania ze wszystkich repo studia. Zmiana pliku idzie przez pull request.</p>
      </header>
      {note && <p role={note.error ? "alert" : "status"} className={note.error ? "text-sm text-destructive" : "text-sm"}>{note.text}</p>}
      {state === "loading" && <p role="status" className="text-sm text-muted-foreground">Pytam GitHuba...</p>}

      {data && !data.configured && (
        <p className="glass rounded-[var(--radius-card)] p-6">
          Brak tokenu: w .env.production strony ustaw GITHUB_PIPELINES_TOKEN (fine-grained, organizacja Two-Steps-Studio, wszystkie repo, uprawnienia Actions, Contents, Pull requests i Workflows: Read and write).
        </p>
      )}

      {data?.configured && open && <WorkflowEditor repo={open.repo} path={open.path} canChange={data.canChange} onBack={() => { setOpen(null); load(); }} />}

      {data?.configured && !open && (
        <>
          {data.site && <SiteStatus site={data.site} />}
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtr">
            {(Object.keys(FILTERS) as Filter[]).map((key) => (
              <Button key={key} size="sm" variant={filter === key ? "default" : "outline"} aria-pressed={filter === key} onClick={() => setFilter(key)}>
                {FILTERS[key]} ({all.filter((p) => matches(key, p)).length})
              </Button>
            ))}
          </div>
          {shown.length === 0 && <p>Nic tu nie czeka.</p>}
          {shown.map(({ repo, list }) => (
            <section key={repo.repo} className="glass flex flex-col gap-4 rounded-[var(--radius-card)] p-4 md:p-6" aria-label={repo.repo}>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="flex min-w-0 flex-1 basis-60 items-center gap-2 text-xl">
                  <a href={repo.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 break-words hover:underline">
                    {repo.repo.split("/")[1]} <ExternalLink className="size-4 shrink-0" aria-hidden />
                  </a>
                  {repo.isPrivate && <Lock className="size-4 shrink-0 text-muted-foreground" role="img" aria-label="Prywatne repo" />}
                </h2>
                {data.canChange && repo.readable && <Button size="sm" variant="ghost" onClick={() => setOpen({ repo, path: null })}>Dodaj pipeline</Button>}
              </div>
              {!repo.readable && <p className="text-sm text-destructive">Token nie widzi Actions w tym repo.</p>}
              {repo.readable && !repo.pipelines.length && <p className="text-sm text-muted-foreground">To repo nie ma jeszcze żadnego pipeline&apos;u.</p>}
              {list.length > 0 && (
                <ul className="flex flex-col gap-3">
                  {list.map((p) => (
                    <PipelineRow key={p.id} repo={repo.repo} pipeline={p} canChange={data.canChange} busy={busy}
                      onAction={(action, run) => ask({ repo: repo.repo, pipeline: p, action, run })} onOpen={() => setOpen({ repo, path: p.path })} />
                  ))}
                </ul>
              )}
            </section>
          ))}
        </>
      )}

      <AlertDialog open={!!pending} onOpenChange={(isOpen) => !isOpen && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pending?.action === "disable" ? "Wyłączyć" : "Uruchomić"} {pending?.pipeline.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              {pending?.action === "disable"
                ? "Nic go nie uruchomi, dopóki go nie włączysz. Kolejne zmiany w tym repo przejdą bez tego sprawdzenia."
                : "Ruszy na głównej gałęzi. Pipeline'y wydań i publikacji mogą wypuścić nową wersję."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anuluj</AlertDialogCancel>
            <AlertDialogAction onClick={() => pending && act(pending)}>Tak</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
