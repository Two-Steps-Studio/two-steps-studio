"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { DiscordIdPicker, type GuildChannel } from "@/components/admin/DiscordIdPicker";
import type { AdminEvent } from "@/lib/events";

// Internal tool, Polish only like the rest of /admin. Events live in the
// bot's tables; people sign up on Discord with /event_join.

const empty = { name: "", description: "", date: "", max: "", channel: "", remind: true };

export default function AdminEventsPage() {
  const [events, setEvents] = useState<AdminEvent[] | null>(null);
  const [state, setState] = useState<"loading" | "forbidden" | "ready">("loading");
  const [channels, setChannels] = useState<GuildChannel[]>([]);
  const [form, setForm] = useState(empty);
  const [removing, setRemoving] = useState<AdminEvent | null>(null);
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);

  const load = useCallback(() => {
    fetch("/api/admin/events")
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) return setState("forbidden");
        const body = await res.json().catch(() => ({}));
        if (!res.ok) setNote({ text: body.error || "Nie udało się wczytać eventów.", error: true });
        setEvents(body.events ?? []);
        setState("ready");
      })
      .catch(() => setNote({ text: "Nie udało się wczytać eventów.", error: true }));
  }, []);
  useEffect(() => {
    load();
    fetch("/api/admin/guild-options")
      .then((res) => res.json())
      .then((d) => setChannels((d.channels || []).filter((c: GuildChannel) => c.type === "text")))
      .catch(() => {});
  }, [load]);

  if (state === "loading") return null;
  if (state === "forbidden") return <p className="mx-auto mt-20 max-w-md text-center">Ta strona jest dla administratorów.</p>;

  const set = (patch: Partial<typeof empty>) => setForm((f) => ({ ...f, ...patch }));
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.name, description: form.description, event_date: form.date ? new Date(form.date).toISOString() : "",
        max_participants: form.max, channel_id: form.channel.trim(), remind: form.remind,
      }),
    });
    const out = await res.json().catch(() => null);
    if (!res.ok) return setNote({ text: out?.error || "Nie udało się.", error: true });
    setNote({
      text: !form.channel ? "Event dodany." : out?.queued ? "Event dodany, bot ogłosi go w ciągu minuty." : "Event dodany, ale ogłoszenie nie weszło do kolejki: wklej src/db/rebuild-all.sql w Supabase.",
      error: !!form.channel && !out?.queued,
    });
    setForm(empty);
    load();
  };
  const remove = async (ev: AdminEvent) => {
    const res = await fetch(`/api/admin/events?id=${ev.id}`, { method: "DELETE" });
    setNote(res.ok ? { text: `Usunięty: ${ev.name}.`, error: false } : { text: "Nie udało się usunąć.", error: true });
    load();
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 p-4 md:p-8">
      <header>
        <h1 className="flex items-center gap-3 text-4xl"><CalendarDays className="size-8" aria-hidden /> Eventy</h1>
        <p className="text-muted-foreground">Eventy społeczności. Ludzie zapisują się na Discordzie przez /event_join.</p>
      </header>
      {note && <p role={note.error ? "alert" : "status"} className={note.error ? "text-sm text-destructive" : "text-sm"}>{note.text}</p>}

      <form onSubmit={create} className="glass grid gap-3 rounded-[var(--radius-card)] p-6 md:grid-cols-2">
        <h2 className="text-xl md:col-span-2">Nowy event</h2>
        <label className="flex flex-col gap-1 text-sm">Nazwa
          <Input value={form.name} onChange={(e) => set({ name: e.target.value })} maxLength={100} required />
        </label>
        <label className="flex flex-col gap-1 text-sm">Kiedy
          <Input type="datetime-local" value={form.date} onChange={(e) => set({ date: e.target.value })} required />
        </label>
        <label className="flex flex-col gap-1 text-sm md:col-span-2">Opis (opcjonalny)
          <textarea value={form.description} onChange={(e) => set({ description: e.target.value })} maxLength={1000} rows={3}
            className="rounded-md border border-[var(--border-color)] bg-[var(--card-bg)] px-3 py-2 text-sm" />
        </label>
        <label className="flex flex-col gap-1 text-sm">Limit miejsc (puste = bez limitu)
          <Input type="number" min={1} max={1000} value={form.max} onChange={(e) => set({ max: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1 text-sm">Ogłoś na kanale (opcjonalnie)
          <DiscordIdPicker value={form.channel} onChange={(channel) => set({ channel })} options={channels} kind="channel" />
        </label>
        <label className="flex items-center gap-2 text-sm md:col-span-2">
          <input type="checkbox" checked={form.remind} disabled={!form.channel} onChange={(e) => set({ remind: e.target.checked })} />
          Przypomnij na kanale godzinę przed startem
        </label>
        <Button type="submit" className="md:col-span-2 md:justify-self-start">Dodaj event</Button>
      </form>

      <section aria-label="Nadchodzące eventy" className="flex flex-col gap-3">
        <h2 className="text-xl">Nadchodzące</h2>
        {events?.length === 0 && <p className="text-sm text-muted-foreground">Nic zaplanowanego.</p>}
        {events?.map((ev) => (
          <article key={ev.id} className="glass flex flex-col gap-2 rounded-[var(--radius-card)] p-4 text-sm">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <h3 className="text-lg font-semibold">{ev.name}</h3>
              <span className="text-muted-foreground">
                {new Date(ev.event_date).toLocaleString("pl-PL", { dateStyle: "full", timeStyle: "short" })}
              </span>
              <span className="ml-auto tabular-nums">
                {ev.participants.length}{ev.max_participants ? ` / ${ev.max_participants}` : ""} zapisanych
              </span>
            </div>
            {ev.description && <p className="text-muted-foreground">{ev.description}</p>}
            {ev.participants.length > 0 && (
              <p className="text-xs text-muted-foreground">{ev.participants.map((p) => p.username || p.user_id).join(", ")}</p>
            )}
            <div className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground">Zapisy: /event_join id:{ev.id}</span>
              <Button size="sm" variant="ghost" className="ml-auto text-destructive" onClick={() => setRemoving(ev)}>Usuń</Button>
            </div>
          </article>
        ))}
      </section>

      <AlertDialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Usunąć „{removing?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Znikną też zapisy ({removing?.participants.length ?? 0} osób) i zaplanowane przypomnienie. Ogłoszenia już wysłane na Discordzie zostają.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anuluj</AlertDialogCancel>
            <AlertDialogAction onClick={() => removing && remove(removing)}>Usuń</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
