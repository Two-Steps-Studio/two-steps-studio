"use client";

import { useState } from "react";
import { CheckCircle2, EyeOff } from "lucide-react";
import Link from "@/components/locale-link";
import { Button } from "@/components/ui/button";
import { availability, type AdminGame } from "@/lib/game-availability";
import { callApi } from "@/lib/publish-build";
import { projectPath } from "@/lib/projects";

/** The end of an upload: what players see now, read back from the server. */
export function UploadResult({ game, onChange }: { game: AdminGame; onChange: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const live = availability(game) === "live";

  const show = async () => {
    setBusy(true);
    setError("");
    try {
      await callApi("/api/games", { method: "PUT", body: { id: game.id, status: "published", visibility: "public" } });
      await onChange();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section role="status" className="glass flex flex-col items-start gap-4 rounded-[var(--radius-card)] p-6 md:p-8">
      {live
        ? <CheckCircle2 className="size-12 text-green-700 dark:text-green-400" aria-hidden />
        : <EyeOff className="size-12 text-muted-foreground" aria-hidden />}
      <h2 className="break-words text-2xl">{live ? "Gracze mogą już pobrać grę" : "Wrzucone, ale gracze jeszcze jej nie widzą"}</h2>
      <p className="break-words">
        {game.title}, wersja {game.current?.version}.{" "}
        {live ? "Kto ma starszą wersję, zobaczy w aplikacji przycisk aktualizacji." : "Gra jest ukryta. Możesz ją pokazać teraz albo później z listy gier."}
      </p>
      {error && <p role="alert" className="text-sm font-semibold text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-3">
        {live && game.slug && (
          <Button asChild><Link href={projectPath({ island: "games", slug: game.slug })}>Zobacz stronę gry</Link></Button>
        )}
        {!live && <Button disabled={busy} onClick={show}>Pokaż grę graczom</Button>}
        <Button asChild variant="outline"><Link href={`/dev/games?edit=${game.id}`}>Okładka i opis</Link></Button>
        <Button asChild variant="ghost"><Link href="/admin/games">Wszystkie gry</Link></Button>
      </div>
    </section>
  );
}
