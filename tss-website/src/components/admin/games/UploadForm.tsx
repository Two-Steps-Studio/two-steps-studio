"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { addSample, minutesLeft, speedOf, type SpeedSample } from "@/lib/download-speed";
import { formatBytes } from "@/lib/format-bytes";
import { nextVersion, type AdminGame } from "@/lib/game-availability";
import type { Build } from "@/lib/game-build";
import { isValidVersion } from "@/lib/game-manifest";
import { callApi, publishBuild, type UploadProgress, type UploadSession } from "@/lib/publish-build";
import { BuildPicker } from "./BuildPicker";

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t border-[var(--border-color)] pt-6">
      <h2 className="flex items-center gap-3 text-xl">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-games-bg text-base font-bold text-games-ink">{n}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

/** With `game`: a new version of it. Without: a new game, created when the upload starts. */
export function UploadForm({ game, onDone }: { game?: AdminGame; onDone: (gameId: number) => Promise<void> }) {
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [build, setBuild] = useState<Build | null>(null);
  const [exe, setExe] = useState("");
  const [version, setVersion] = useState(() => (game?.current ? nextVersion(game.current.version, game.versions) : "1.0.0"));
  const [notes, setNotes] = useState("");
  const [showNow, setShowNow] = useState(true);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [speed, setSpeed] = useState<number | null>(null);
  const samples = useRef<SpeedSample[]>([]);
  // Kept between tries: the game made for this form and the files already sent.
  const newGameId = useRef<number | null>(null);
  const session = useRef<UploadSession>({ releaseId: null, done: new Map() });

  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const pickBuild = (next: Build | null) => {
    setBuild(next);
    setError("");
    setFailed(false);
    session.current.done.clear();
    const last = game?.current?.executable_path;
    setExe(next ? (last && next.exes.includes(last) ? last : next.exes[0]) : "");
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const number = version.trim();
    if (!build) return setError("Najpierw wybierz folder albo ZIP z grą.");
    if (!isValidVersion(number)) return setError("Numer wersji może mieć litery, cyfry, kropki i myślniki, na przykład 1.0.0.");
    if (game?.versions.includes(number)) return setError(`Wersja ${number} już była. Wpisz wyższy numer.`);

    setError("");
    setBusy(true);
    samples.current = [];
    try {
      const page = { title: title.trim(), short_description: summary.trim() };
      if (!game && newGameId.current === null) {
        const created = await callApi<{ id: number }>("/api/games", { method: "POST", body: { ...page, status: "draft", visibility: "private" } }, false);
        newGameId.current = created.id;
      }
      const gameId = game?.id ?? newGameId.current!;
      await publishBuild({
        gameId, version: number, exe, notes: notes.trim(), build, session: session.current,
        onProgress: (p) => {
          samples.current = addSample(samples.current, { at: Date.now(), bytes: p.bytesDone });
          setSpeed(speedOf(samples.current));
          setProgress(p);
        },
      });
      if (!game) {
        await callApi("/api/games", { method: "PUT", body: { id: gameId, ...page, ...(showNow && { status: "published", visibility: "public" }) } });
      }
      await onDone(gameId);
    } catch (e) {
      setError((e as Error).message);
      setFailed(true);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const step = game ? 0 : 1;
  return (
    <form onSubmit={submit} className="flex max-w-2xl flex-col gap-8">
      {!game && (
        <Step n={1} title="Jak nazywa się gra?">
          <label className="flex flex-col gap-1.5 text-sm">
            Nazwa
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required disabled={busy} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            Krótki opis (nieobowiązkowy)
            <Input value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={300} disabled={busy} />
          </label>
        </Step>
      )}

      <Step n={step + 1} title="Wybierz grę z dysku">
        <p className="text-sm text-muted-foreground">Cały folder, do którego Unity zapisało grę: plik .exe, folder _Data i UnityPlayer.dll. Nie musisz go pakować.</p>
        <BuildPicker build={build} exe={exe} disabled={busy} onBuild={pickBuild} onExe={setExe} />
      </Step>

      <Step n={step + 2} title="Numer wersji">
        <label className="flex max-w-48 flex-col gap-1.5 text-sm">
          {game?.current ? `Teraz jest ${game.current.version}, nowa to` : "Wersja"}
          <Input value={version} onChange={(e) => setVersion(e.target.value)} placeholder="1.0.0" maxLength={50} required disabled={busy} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          Co nowego (nieobowiązkowe)
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} disabled={busy} />
        </label>
      </Step>

      <div className="flex flex-col gap-4 border-t border-[var(--border-color)] pt-6">
        {!game && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={showNow} onChange={(e) => setShowNow(e.target.checked)} disabled={busy} />
            Pokaż grę graczom od razu po wrzuceniu
          </label>
        )}
        {error && <p role="alert" className="break-words text-sm font-semibold text-destructive">{error}</p>}
        {busy && build && (
          <div className="flex flex-col gap-2 text-sm">
            <Progress value={progress && build.totalBytes ? (progress.bytesDone / build.totalBytes) * 100 : 0} aria-label="Postęp wysyłania" />
            <p className="tabular-nums">
              {!progress ? "Przygotowuję..."
                : progress.filesDone === build.files.length ? "Wszystko wysłane, sprawdzam pliki na serwerze..."
                : `Plik ${progress.filesDone + 1} z ${build.files.length}, ${formatBytes(progress.bytesDone)} z ${formatBytes(build.totalBytes)}${speed ? `, jeszcze ok. ${minutesLeft(build.totalBytes - progress.bytesDone, speed)} min` : ""}`}
            </p>
            <p className="truncate text-muted-foreground">{progress?.currentFile || "\u00a0"}</p>
            <p className="font-semibold">Nie zamykaj tej karty, dopóki pliki się wysyłają.</p>
          </div>
        )}
        <Button type="submit" size="lg" disabled={busy || !build} className="self-start">
          <Upload className="size-4" aria-hidden />
          {busy ? "Wysyłam..." : failed ? "Spróbuj ponownie" : game ? "Wrzuć nową wersję" : "Wrzuć grę"}
        </Button>
      </div>
    </form>
  );
}
