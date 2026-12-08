"use client";

import { useEffect, useState } from "react";
import { Flag, ShieldCheck } from "lucide-react";
import Link from "@/components/locale-link";
import { Button } from "@/components/ui/button";
import type { ModerationAction, QueueItem } from "@/lib/moderation";

// Internal tool, Polish only like the rest of /admin. Reachable by
// MODERATOR and up; /api/moderation does the real check.

const TYPE_LABEL = { post: "Wpis", comment: "Komentarz", project: "Projekt", profile: "Profil" } as const;
const REASON_LABEL = { spam: "Spam", abuse: "Obraźliwe", nsfw: "18+", other: "Inne" } as const;

export default function ModerationPage() {
  const [queue, setQueue] = useState<QueueItem[] | null>(null);
  const [state, setState] = useState<"loading" | "forbidden" | "error" | "ready">("loading");
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/moderation")
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) return setState("forbidden");
        if (!res.ok) return setState("error");
        setQueue((await res.json()).queue);
        setState("ready");
      })
      .catch(() => setState("error"));
  }, []);

  const act = async (item: QueueItem, action: ModerationAction) => {
    const key = `${item.target_type}:${item.target_id}`;
    setBusy(key);
    const res = await fetch("/api/moderation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, target_type: item.target_type, target_id: item.target_id }),
    });
    setBusy(null);
    if (res.ok) setQueue((q) => q?.filter((i) => `${i.target_type}:${i.target_id}` !== key) ?? null);
    else setState("error");
  };

  if (state === "loading") return null;
  if (state === "forbidden") {
    return <p className="mx-auto mt-20 max-w-md text-center">Ta strona jest dla moderatorów.</p>;
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 p-4 md:p-8">
      <header>
        <h1 className="flex items-center gap-3 text-4xl">
          <Flag className="size-8" aria-hidden /> Moderacja
        </h1>
        <p className="text-muted-foreground">
          Zgłoszenia ze Społeczności. Trzy zgłoszenia od różnych osób ukrywają wpis lub komentarz automatycznie.
        </p>
      </header>
      {state === "error" && <p role="alert" className="text-destructive">Coś poszło nie tak. Odśwież stronę.</p>}
      {queue?.length === 0 && (
        <p className="glass flex items-center gap-2 rounded-[var(--radius-card)] p-6">
          <ShieldCheck className="size-5" aria-hidden /> Brak otwartych zgłoszeń.
        </p>
      )}
      <ul className="flex flex-col gap-4">
        {queue?.map((item) => {
          const key = `${item.target_type}:${item.target_id}`;
          const hideable = item.target_type === "post" || item.target_type === "comment";
          return (
            <li key={key} className="glass flex flex-col gap-3 rounded-[var(--radius-card)] p-4">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="rounded-full bg-[var(--surface-hover)] px-2.5 py-0.5 font-semibold">
                  {TYPE_LABEL[item.target_type]}
                </span>
                <span>Zgłoszenia: {item.report_ids.length}</span>
                {Object.entries(item.reasons).map(([r, n]) => (
                  <span key={r} className="text-muted-foreground">
                    {REASON_LABEL[r as keyof typeof REASON_LABEL]} ×{n}
                  </span>
                ))}
                {item.preview?.hidden && (
                  <span className="rounded-full bg-games-bg px-2.5 py-0.5 text-games-ink">ukryte</span>
                )}
              </div>
              {item.preview ? (
                <p className="line-clamp-4 whitespace-pre-wrap break-words">{item.preview.text}</p>
              ) : (
                <p className="text-muted-foreground">Usunięte przez autora.</p>
              )}
              {item.notes.length > 0 && (
                <ul className="list-disc pl-5 text-sm text-muted-foreground">
                  {item.notes.map((n, i) => <li key={i}>{n}</li>)}
                </ul>
              )}
              <div className="flex flex-wrap gap-2">
                {item.preview?.href && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={item.preview.href}>Otwórz</Link>
                  </Button>
                )}
                {hideable && item.preview && !item.preview.hidden && (
                  <Button size="sm" variant="destructive" disabled={busy === key} onClick={() => act(item, "hide")}>
                    Ukryj
                  </Button>
                )}
                {hideable && item.preview?.hidden && (
                  <Button size="sm" disabled={busy === key} onClick={() => act(item, "restore")}>
                    Przywróć
                  </Button>
                )}
                <Button size="sm" variant="ghost" disabled={busy === key} onClick={() => act(item, "dismiss")}>
                  {item.preview?.hidden ? "Zostaw ukryte, zamknij" : "Odrzuć zgłoszenia"}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
