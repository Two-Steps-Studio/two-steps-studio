"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toProxiedAvatarUrl } from "@/lib/discord-avatar";
import { LOCK_CHOICES, NICK_MAX, NICK_MIN, NOTE_MAX, PROFILE_REASONS, type ModeratedProfile, type ProfileReason } from "@/lib/profile-moderation";

const select = "h-10 rounded-md border border-[var(--border-color)] bg-[var(--card-bg)] px-2 text-sm";
const ENDPOINT = "/api/moderation/profiles";

export function ProfileModerationDialog({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: () => void }) {
  const [person, setPerson] = useState<ModeratedProfile | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [changeNick, setChangeNick] = useState(false);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [nick, setNick] = useState(() => `user-${Math.floor(1000 + Math.random() * 9000)}`);
  const [reason, setReason] = useState<ProfileReason | "">("");
  const [note, setNote] = useState("");
  // Index in LOCK_CHOICES: a <select> value cannot be null.
  const [lock, setLock] = useState(1);

  useEffect(() => {
    let cancelled = false;
    fetch(`${ENDPOINT}?id=${encodeURIComponent(id)}`)
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (cancelled) return;
        if (res.ok && body?.profiles[0]) setPerson(body.profiles[0]);
        else setProblem(res.ok ? "Nie ma takiej osoby." : body?.error || "Nie udało się wczytać osoby.");
      })
      .catch(() => { if (!cancelled) setProblem("Nie udało się wczytać osoby."); });
    return () => { cancelled = true; };
  }, [id]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setProblem(null);
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: id, nick: changeNick ? nick : undefined, remove_avatar: removeAvatar, reason, note, lock_days: LOCK_CHOICES[lock].days,
      }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setProblem((await res?.json().catch(() => null))?.error || "Nie udało się zapisać.");
    toast.success("Zmienione. Osoba dostała powiadomienie z powodem.");
    onDone();
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Zmień nick lub profilowe</DialogTitle>
          <DialogDescription>Osoba dostanie powiadomienie z powodem, bez informacji, kto to zmienił.</DialogDescription>
        </DialogHeader>
        {person && (
          <form onSubmit={save} className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <Avatar className="size-16">
                <AvatarImage src={toProxiedAvatarUrl(person.avatar_url)} alt="Obecne profilowe" />
                <AvatarFallback className="text-xl uppercase">{(person.username ?? "?").slice(0, 1)}</AvatarFallback>
              </Avatar>
              <p className="min-w-0 break-words text-lg font-semibold">{person.username ?? person.id}<br /><span className="text-sm font-normal text-muted-foreground">/u/{person.handle}</span></p>
            </div>
            <div className="flex flex-col gap-2 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" className="size-4" checked={changeNick} onChange={(e) => setChangeNick(e.target.checked)} />
                Zmień nick i adres profilu
              </label>
              {changeNick && <Input value={nick} onChange={(e) => setNick(e.target.value)} minLength={NICK_MIN} maxLength={NICK_MAX} required aria-label="Nowy nick" />}
              <label className="flex items-center gap-2">
                <input type="checkbox" className="size-4" checked={removeAvatar} disabled={!person.avatar_url} onChange={(e) => setRemoveAvatar(e.target.checked)} />
                {person.avatar_url ? "Usuń profilowe" : "Usuń profilowe (nie ma żadnego)"}
              </label>
            </div>
            <label className="flex flex-col gap-1 text-sm">Powód
              <select className={select} value={reason} required onChange={(e) => setReason(e.target.value as ProfileReason)}>
                <option value="" disabled>Wybierz powód</option>
                {Object.entries(PROFILE_REASONS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">{reason === "other" ? "Dopisek" : "Dopisek (opcjonalnie)"}
              <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={NOTE_MAX} required={reason === "other"} placeholder="Osoba zobaczy go w powiadomieniu" />
            </label>
            <label className="flex flex-col gap-1 text-sm">Nowy nick lub zdjęcie może ustawić
              <select className={select} value={lock} onChange={(e) => setLock(Number(e.target.value))}>
                {LOCK_CHOICES.map((c, i) => <option key={c.label} value={i}>{c.label}</option>)}
              </select>
              <span className="text-xs text-muted-foreground">Do starego nicku i zdjęcia nie wróci w żadnym wypadku, także przez Discorda.</span>
            </label>
            {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>Anuluj</Button>
              <Button type="submit" variant="destructive" disabled={busy || (!changeNick && !removeAvatar)}>Zapisz</Button>
            </DialogFooter>
          </form>
        )}
        {!person && (problem ? <p role="alert" className="text-sm text-destructive">{problem}</p> : <p role="status" className="text-sm text-muted-foreground">Wczytuję...</p>)}
      </DialogContent>
    </Dialog>
  );
}
