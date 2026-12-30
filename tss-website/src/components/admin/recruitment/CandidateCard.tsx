"use client";

import { useState } from "react";
import { ExternalLink, Mail } from "lucide-react";
import { CopyEmail } from "@/components/CopyEmail";
import Link from "@/components/locale-link";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { APPLICATION_STATUSES, AREAS, applicationMail, type Application, type ApplicationStatus, type Area } from "@/lib/recruitment";
import type { ApplicationChange } from "./Candidates";
import { AREA_LABEL, STATUS_LABEL, selectClass } from "./labels";

// The next step forward; any other one is in the select.
const NEXT: Partial<Record<ApplicationStatus, { to: ApplicationStatus; label: string }>> = {
  pending: { to: "talk", label: "Zaproś na rozmowę" },
  talk: { to: "trial", label: "Zacznij okres próbny" },
  trial: { to: "accepted", label: "Przyjmij" },
};

export function CandidateCard({ a, isAdmin, times, save }: {
  a: Application;
  isAdmin: boolean;
  /** How many applications came from this address. */
  times: number;
  save: (change: ApplicationChange) => Promise<void>;
}) {
  const [note, setNote] = useState(a.staff_note ?? "");
  const [busy, setBusy] = useState(false);
  const run = async (change: ApplicationChange) => {
    setBusy(true);
    await save(change);
    setBusy(false);
  };
  const next = NEXT[a.status];

  return (
    <li className="glass flex flex-col gap-4 rounded-[var(--radius-card)] p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 className="break-words text-xl">{a.name}</h2>
          <p className="break-words text-sm text-muted-foreground">
            {a.position} · <time dateTime={a.created_at}>{new Date(a.created_at).toLocaleDateString("pl-PL", { day: "numeric", month: "long", year: "numeric" })}</time>
            {times > 1 && ` · zgłoszeń z tego adresu: ${times}`}
          </p>
        </div>
        {isAdmin ? (
          <select value={a.area ?? ""} disabled={busy} onChange={(e) => run({ area: e.target.value as Area })} className={selectClass} aria-label={`Dział: ${a.name}`}>
            {!a.area && <option value="" disabled>Bez działu</option>}
            {AREAS.map((x) => <option key={x} value={x}>{AREA_LABEL[x]}</option>)}
          </select>
        ) : a.area && <span className="text-sm">{AREA_LABEL[a.area]}</span>}
      </div>

      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <CopyEmail email={a.email} className="break-all" />
        <span className="break-all">Discord: {a.discord}</span>
        {a.portfolio && /^https?:\/\//.test(a.portfolio) ? (
          <a href={a.portfolio} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-1 underline">Portfolio <ExternalLink className="size-3.5" aria-hidden /></a>
        ) : a.portfolio && <span className="break-all">Portfolio: {a.portfolio}</span>}
      </p>

      <div className="grid gap-4 text-sm md:grid-cols-2">
        <div>
          <h3 className="font-semibold">Doświadczenie</h3>
          <p className="whitespace-pre-line break-words text-muted-foreground">{a.experience}</p>
        </div>
        <div>
          <h3 className="font-semibold">Motywacja</h3>
          <p className="whitespace-pre-line break-words text-muted-foreground">{a.motivation}</p>
        </div>
      </div>

      <form className="flex flex-col items-start gap-2" onSubmit={(e) => { e.preventDefault(); run({ staff_note: note.trim() || null }); }}>
        <label htmlFor={`note-${a.id}`} className="text-sm font-semibold">Notatka zespołu</label>
        <Textarea id={`note-${a.id}`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} rows={2}
          placeholder="Pisz rzeczowo: kandydat może poprosić o wgląd w swoje dane." />
        {note.trim() !== (a.staff_note ?? "") && <Button type="submit" size="sm" variant="outline" disabled={busy}>Zapisz notatkę</Button>}
      </form>

      <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-color)] pt-4">
        {next && <Button size="sm" disabled={busy} onClick={() => run({ status: next.to })}>{next.label}</Button>}
        {next && <Button size="sm" variant="outline" disabled={busy} onClick={() => run({ status: "rejected" })}>Odrzuć</Button>}
        <Button asChild size="sm" variant="outline"><a href={applicationMail(a)}><Mail aria-hidden /> Napisz maila</a></Button>
        {isAdmin && a.status === "accepted" && (
          <Link href={`/admin/members?q=${encodeURIComponent(a.profile_id ?? a.discord)}`} className="text-sm font-semibold underline">Nadaj dział i role w Członkach</Link>
        )}
        <label className="ml-auto flex items-center gap-2 text-sm">
          Etap
          <select value={a.status} disabled={busy} onChange={(e) => run({ status: e.target.value as ApplicationStatus })} className={selectClass}>
            {APPLICATION_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </label>
        {a.reviewer && <p className="w-full text-xs text-muted-foreground">Ostatnia zmiana etapu: {a.reviewer}</p>}
      </div>
    </li>
  );
}
