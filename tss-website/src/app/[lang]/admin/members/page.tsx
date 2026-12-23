"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Users } from "lucide-react";
import Link from "@/components/locale-link";
import { Input } from "@/components/ui/input";
import { BulkBar } from "@/components/admin/members/BulkBar";
import { RoleMappings } from "@/components/admin/members/RoleMappings";
import { ROLE_LABEL, type MembersData } from "@/components/admin/members/members-api";
import type { StudioMember } from "@/lib/members";

// Internal tool, Polish only like the rest of /admin. ADMIN and up;
// /api/admin/members does the real check and is the only writer.

const select = "h-9 rounded-md border border-[var(--border-color)] bg-[var(--card-bg)] px-2 text-sm";
const chip = "rounded-full border border-[var(--border-color)] px-2 py-0.5 text-xs";

function MemberRow({ m, teamName, checked, onToggle }: {
  m: StudioMember;
  teamName: Map<string, string>;
  checked: boolean;
  onToggle: () => void;
}) {
  const off = m.mismatch.missing.length + m.mismatch.extra.length;
  return (
    <li className="flex items-start gap-3 border-b border-[var(--border-color)] py-3">
      <input type="checkbox" checked={checked} onChange={onToggle} aria-label={`Zaznacz ${m.username ?? m.id}`} className="mt-2 size-4" />
      {m.avatar_url
        ? <img src={m.avatar_url} alt="" className="size-9 rounded-full" />
        : <span className="flex size-9 items-center justify-center rounded-full border border-[var(--border-color)] font-semibold uppercase" aria-hidden>{(m.username ?? "?").slice(0, 1)}</span>}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-semibold">{m.username ?? m.id}</span>
          {m.handle && <Link href={`/u/${m.handle}`} className="text-sm text-muted-foreground hover:underline">@{m.handle}</Link>}
          <span className="text-sm tabular-nums text-muted-foreground">poziom {m.level}</span>
          <Link href={`/admin/economy?user=${m.id}`} className="text-sm text-muted-foreground hover:underline">ekonomia</Link>
          {m.warnings > 0 && <Link href="/admin/bot" className="text-sm text-red-600 hover:underline">ostrzeżenia: {m.warnings}</Link>}
        </p>
        <div className="flex flex-wrap gap-1">
          {m.teams.map((t) => (
            <span key={t.team_id} className={chip}>{teamName.get(t.team_id) ?? "?"}{t.role === "lead" ? " · szef" : ""}</span>
          ))}
          {m.roles.map((r) => <span key={r} className={`${chip} font-semibold`}>{ROLE_LABEL[r]}</span>)}
          {m.teams.length === 0 && m.roles.length === 0 && <span className="text-xs text-muted-foreground">Poza studiem</span>}
        </div>
        {off > 0 && (
          <p className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
            <AlertTriangle className="size-3.5" aria-hidden />
            Discord inaczej niż strona
            {m.mismatch.missing.length > 0 && `: brakuje ${m.mismatch.missing.map((n) => `@${n}`).join(", ")}`}
            {m.mismatch.extra.length > 0 && `${m.mismatch.missing.length ? ";" : ":"} ma w nadmiarze ${m.mismatch.extra.map((n) => `@${n}`).join(", ")}`}
          </p>
        )}
      </div>
    </li>
  );
}

export default function AdminMembersPage() {
  const [data, setData] = useState<MembersData | null>(null);
  const [state, setState] = useState<"loading" | "forbidden" | "error" | "ready">("loading");
  // ?q= from a link (an accepted recruitment) starts as the search. The page
  // renders nothing until the first load, so the server's "" never shows.
  const [query, setQuery] = useState(() =>
    typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("q") ?? "");
  const [team, setTeam] = useState("");
  const [onlyOff, setOnlyOff] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);

  const load = useCallback((q: string) => {
    fetch(`/api/admin/members?q=${encodeURIComponent(q)}`)
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) return setState("forbidden");
        if (!res.ok) return setState("error");
        setData(await res.json());
        setState("ready");
      })
      .catch(() => setState("error"));
  }, []);

  // Search waits for a pause in typing; an empty box lists the studio.
  useEffect(() => {
    const t = setTimeout(() => load(query.trim()), query ? 300 : 0);
    return () => clearTimeout(t);
  }, [query, load]);

  const teamName = useMemo(() => new Map((data?.teams ?? []).map((t) => [t.id, t.name])), [data]);
  const shown = useMemo(() => (data?.members ?? []).filter((m) =>
    (!team || m.teams.some((t) => t.team_id === team)) &&
    (!onlyOff || m.mismatch.missing.length + m.mismatch.extra.length > 0)), [data, team, onlyOff]);

  if (state === "loading") return null;
  if (state === "forbidden") return <p className="mx-auto mt-20 max-w-md text-center">Ta strona jest dla administratorów.</p>;
  if (state === "error" || !data) return <p role="alert" className="p-8 text-destructive">Nie udało się wczytać członków.</p>;
  if (data.missing) return <p className="glass m-8 rounded-[var(--radius-card)] p-6">Członkowie zadziałają po wklejeniu src/db/rebuild-all.sql w Supabase.</p>;

  const toggle = (id: string) => setSelected((s) => {
    const next = new Set(s);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const done = (text: string, error = false) => {
    setNote({ text, error });
    if (!error) { setSelected(new Set()); load(query.trim()); }
  };
  const allShown = shown.length > 0 && shown.every((m) => selected.has(m.id));

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 p-4 md:p-8">
      <header>
        <h1 className="flex items-center gap-3 text-4xl">
          <Users className="size-8" aria-hidden /> Członkowie
        </h1>
        <p className="text-muted-foreground">
          Ludzie studia, ich działy i role. Zmiany tutaj i na Discordzie trafiają w obie strony.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Szukaj po nicku, @nazwie albo ID Discorda" className="w-72" aria-label="Szukaj" />
        <select value={team} onChange={(e) => setTeam(e.target.value)} className={select} aria-label="Dział">
          <option value="">Wszystkie działy</option>
          {data.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyOff} onChange={(e) => setOnlyOff(e.target.checked)} className="size-4" />
          Discord inaczej niż strona
        </label>
      </div>

      {note && <p role={note.error ? "alert" : "status"} className={note.error ? "text-sm text-destructive" : "text-sm"}>{note.text}</p>}

      <section aria-label="Lista członków">
        <label className="flex items-center gap-3 border-b border-[var(--border-color)] pb-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={allShown}
            onChange={() => setSelected(allShown ? new Set() : new Set(shown.map((m) => m.id)))}
            className="size-4"
          />
          {query ? `Wyniki: ${shown.length}` : `W studiu: ${shown.length}`}
        </label>
        <ul>
          {shown.map((m) => (
            <MemberRow key={m.id} m={m} teamName={teamName} checked={selected.has(m.id)} onToggle={() => toggle(m.id)} />
          ))}
        </ul>
        {shown.length === 0 && (
          <p className="py-6 text-sm text-muted-foreground">
            {query ? "Nikogo takiego nie ma." : "Nikogo jeszcze nie ma w studiu. Wyszukaj osobę i przyjmij ją do działu."}
          </p>
        )}
      </section>

      {selected.size > 0 && (
        <BulkBar ids={[...selected]} teams={data.teams} isOwner={data.viewer.isOwner} onDone={done} />
      )}

      <RoleMappings data={data} isOwner={data.viewer.isOwner} onDone={done} />
    </div>
  );
}
