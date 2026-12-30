"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { askConfirm } from "@/components/ui/confirm";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toProxiedAvatarUrl } from "@/lib/discord-avatar";
import { lockedUntil, type ModeratedProfile } from "@/lib/profile-moderation";
import { ProfileModerationDialog } from "./ProfileModerationDialog";

/** Whose nick and picture the dialog is about; opened from a report, a link or this list. */
export type Subject = { id: string };

const lockLabel = (value: string | null) => {
  const lock = lockedUntil(value);
  if (!lock) return null;
  return lock === "forever" ? "do odwołania" : `do ${lock.toLocaleDateString("pl-PL")}`;
};

export function ProfileModerationPanel({ subject, setSubject, onChanged }: {
  subject: Subject | null;
  setSubject: (s: Subject | null) => void;
  onChanged: () => void;
}) {
  const [query, setQuery] = useState("");
  const [profiles, setProfiles] = useState<ModeratedProfile[]>([]);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback((q: string) => {
    fetch(`/api/moderation/profiles?q=${encodeURIComponent(q)}`)
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        setProblem(res.ok ? null : body?.error || "Nie udało się wczytać osób.");
        setProfiles(res.ok ? body.profiles : []);
      })
      .catch(() => setProblem("Nie udało się wczytać osób."));
  }, []);

  // Search waits for a pause in typing; an empty box lists current locks.
  const search = query.trim();
  useEffect(() => {
    const t = setTimeout(() => load(search), search ? 300 : 0);
    return () => clearTimeout(t);
  }, [search, load]);

  // ?user= from /admin/members opens that person right away.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("user");
    if (id) setSubject({ id });
  }, [setSubject]);

  const unlock = async (p: ModeratedProfile) => {
    const yes = await askConfirm({
      title: `Zdjąć blokadę: ${p.username ?? p.id}?`,
      description: "Ta osoba będzie mogła ustawić dowolny nick i zdjęcie, także te poprzednie.",
      action: "Zdejmij blokadę",
    });
    if (!yes) return;
    const res = await fetch("/api/moderation/profiles", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ unlock: p.id }),
    }).catch(() => null);
    if (res?.ok) { toast.success("Blokada zdjęta."); load(search); }
    else toast.error((await res?.json().catch(() => null))?.error || "Nie udało się zdjąć blokady.");
  };

  return (
    <section aria-labelledby="profile-moderation" className="flex flex-col gap-3">
      <h2 id="profile-moderation" className="text-xl">Nick i profilowe</h2>
      <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Szukaj po nicku, @nazwie albo ID Discorda" aria-label="Szukaj osoby" />
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      {!problem && profiles.length === 0 && search && <p className="text-sm text-muted-foreground">Nikogo takiego nie ma.</p>}
      {profiles.length > 0 && (
        <>
          {!search && <h3 className="text-sm font-semibold text-muted-foreground">Z blokadą zmiany</h3>}
          <ul>
            {profiles.map((p) => {
              const nick = lockLabel(p.nick_locked_until);
              const avatar = lockLabel(p.avatar_locked_until);
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-3 border-b border-[var(--border-color)] py-3">
                  <Avatar className="size-10">
                    <AvatarImage src={toProxiedAvatarUrl(p.avatar_url)} alt="" />
                    <AvatarFallback className="uppercase">{(p.username ?? "?").slice(0, 1)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-48 flex-1">
                    <p className="break-words font-semibold">{p.username ?? p.id} <span className="text-sm font-normal text-muted-foreground">@{p.handle}</span></p>
                    {(nick || avatar) && (
                      <p className="text-sm text-muted-foreground">
                        Zablokowane: {[nick && `nick ${nick}`, avatar && `profilowe ${avatar}`].filter(Boolean).join(", ")}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(nick || avatar) && <Button size="sm" variant="ghost" onClick={() => unlock(p)}>Zdejmij blokadę</Button>}
                    <Button size="sm" variant="outline" aria-label={`Zmień: ${p.username ?? p.id}`} onClick={() => setSubject({ id: p.id })}>Zmień</Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {subject && (
        <ProfileModerationDialog
          key={subject.id}
          id={subject.id}
          onClose={() => setSubject(null)}
          onDone={() => { setSubject(null); load(search); onChanged(); }}
        />
      )}
    </section>
  );
}
