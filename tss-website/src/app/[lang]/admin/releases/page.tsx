"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { desktopBuildRefusal, type DraftRelease, type ReleaseRepo, type ReleasesOverview } from "@/lib/releases";

// Internal tool, Polish only like the rest of /admin. GitHub builds and keeps
// the releases; here the Owner starts the desktop build and publishes drafts.

type Data = ReleasesOverview & { canRelease: boolean };
type Pending = { title: string; text: string; body: Record<string, unknown> };

const RUN_LABEL: Record<string, string> = { success: "gotowe", failure: "nie udało się", cancelled: "anulowane" };
const date = (iso: string) => (iso ? new Date(iso).toLocaleString("pl-PL", { dateStyle: "short", timeStyle: "short" }) : "");

export default function AdminReleasesPage() {
  const [data, setData] = useState<Data | null>(null);
  const [state, setState] = useState<"loading" | "forbidden" | "ready">("loading");
  const [pending, setPending] = useState<Pending | null>(null);
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);

  const load = useCallback(() => {
    fetch("/api/admin/releases")
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) return setState("forbidden");
        setData(await res.json());
        setState("ready");
      })
      .catch(() => setNote({ text: "Nie udało się wczytać wydań.", error: true }));
  }, []);
  useEffect(load, [load]);

  if (state === "loading") return null;
  if (state === "forbidden") return <p className="mx-auto mt-20 max-w-md text-center">Ta strona jest dla administratorów.</p>;
  if (!data) return null;

  const run = async (body: Record<string, unknown>) => {
    const res = await fetch("/api/admin/releases", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const out = await res.json().catch(() => null);
    setNote(res.ok
      ? { text: body.action === "publish" ? `Opublikowane: ${out?.tag}.` : "Budowanie ruszyło. Szkic pojawi się tu za ok. 20 minut.", error: false }
      : { text: out?.error || "Nie udało się.", error: true });
    load();
  };
  const publish = (repo: ReleaseRepo, d: DraftRelease) => setPending({
    title: `Opublikować ${d.name}?`,
    text: repo === "desktop"
      ? "Wszystkie zainstalowane aplikacje dostaną tę aktualizację, a /download zacznie ją oferować w ciągu 10 minut. Cofnąć można tylko nowym wydaniem."
      : "Wtyczka pojawi się na /records/plugins dla wszystkich.",
    body: { action: "publish", repo, release_id: d.id },
  });

  const drafts = (repo: ReleaseRepo, list: DraftRelease[]) => list.length === 0
    ? <p className="text-sm text-muted-foreground">Brak szkiców do publikacji.</p>
    : (
      <ul className="flex flex-col gap-2">
        {list.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-3 border-b border-[var(--border-color)] pb-2 text-sm">
            <a href={d.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 font-semibold underline">
              {d.name} <ExternalLink className="size-3.5" aria-hidden />
            </a>
            <span className="text-xs text-muted-foreground">{d.assets} plików, {date(d.createdAt)}</span>
            {data.canRelease && <Button size="sm" className="ml-auto" disabled={d.assets === 0} onClick={() => publish(repo, d)}>Opublikuj</Button>}
          </li>
        ))}
      </ul>
    );

  const desktop = data.desktop;
  const refusal = desktop ? desktopBuildRefusal(desktop) : null;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 p-4 md:p-8">
      <header>
        <h1 className="flex items-center gap-3 text-4xl"><Rocket className="size-8" aria-hidden /> Wydania aplikacji</h1>
        <p className="text-muted-foreground">Aplikacja desktopowa i wtyczki audio. Buduje GitHub, tu startujesz i publikujesz.</p>
      </header>
      {note && <p role={note.error ? "alert" : "status"} className={note.error ? "text-sm text-destructive" : "text-sm"}>{note.text}</p>}

      {!data.configured ? (
        <p className="glass rounded-[var(--radius-card)] p-6">
          Brak tokenu: w .env.production strony ustaw GITHUB_RELEASES_TOKEN (fine-grained, repo strony i repo wtyczek, uprawnienia Actions i Contents: Read and write).
        </p>
      ) : (
        <>
          <section className="glass flex flex-col gap-3 rounded-[var(--radius-card)] p-6" aria-label="Aplikacja desktopowa">
            <h2 className="text-xl">Aplikacja desktopowa</h2>
            {!desktop ? <p className="text-sm text-destructive">GitHub nie odpowiada albo token nie ma dostępu do repo strony.</p> : (
              <>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                  <dt className="text-muted-foreground">Wydana</dt>
                  <dd>{desktop.published ? `v${desktop.published.version}, ${date(desktop.published.releasedAt)}` : "jeszcze nic"}</dd>
                  <dt className="text-muted-foreground">W main</dt>
                  <dd>{desktop.mainVersion ? `v${desktop.mainVersion}` : "?"}</dd>
                  <dt className="text-muted-foreground">Zmiany w tss-desktop</dt>
                  <dd>{desktop.changedFiles === null ? "?" : `${desktop.changedFiles} plików od wydania`}</dd>
                </dl>
                {desktop.runs[0] && (
                  <p className="text-sm">
                    Ostatnie budowanie: <a href={desktop.runs[0].url} target="_blank" rel="noopener noreferrer" className="underline">
                      {desktop.runs[0].status === "completed" ? RUN_LABEL[desktop.runs[0].conclusion ?? ""] ?? desktop.runs[0].conclusion : "trwa"}
                    </a>, {date(desktop.runs[0].createdAt)}
                  </p>
                )}
                {data.canRelease && (
                  <div className="flex flex-wrap items-center gap-3">
                    <Button disabled={!!refusal} onClick={() => setPending({
                      title: `Zbudować v${desktop.mainVersion}?`,
                      text: "GitHub zbuduje instalatory Windows i Linux i zrobi szkic wydania. Nic nie trafi do ludzi, dopóki go nie opublikujesz.",
                      body: { action: "build_desktop" },
                    })}>Zbuduj v{desktop.mainVersion}</Button>
                    {refusal && <span className="text-sm text-muted-foreground">{refusal}</span>}
                  </div>
                )}
                {drafts("desktop", desktop.drafts)}
              </>
            )}
          </section>

          <section className="glass flex flex-col gap-3 rounded-[var(--radius-card)] p-6" aria-label="Wtyczki audio">
            <h2 className="text-xl">Wtyczki audio</h2>
            {!data.plugins
              ? <p className="text-sm text-muted-foreground">Repo wtyczek (PLUGINS_REPO) nie jest ustawione albo token go nie widzi.</p>
              : <>
                  <p className="text-sm text-muted-foreground">Szkice z {data.plugins.repo}. Budowanie wtyczek zostaje w ich repo.</p>
                  {drafts("plugins", data.plugins.drafts)}
                </>}
          </section>
        </>
      )}

      <AlertDialog open={!!pending} onOpenChange={(open) => !open && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pending?.title}</AlertDialogTitle>
            <AlertDialogDescription>{pending?.text}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anuluj</AlertDialogCancel>
            <AlertDialogAction onClick={() => pending && run(pending.body)}>Tak</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
