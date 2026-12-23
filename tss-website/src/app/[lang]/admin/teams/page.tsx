"use client";

import { useCallback, useEffect, useState } from "react";
import { Briefcase, X } from "lucide-react";
import Link from "@/components/locale-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AdminTeam, TeamRole } from "@/lib/teams";

// Internal tool, Polish only like the rest of /admin. ADMIN and up;
// /api/admin/teams does the real check and is the only writer.

const ROLE_LABEL: Record<TeamRole, string> = { lead: "Prowadzi", member: "Członek" };
const select = "h-9 rounded-md border border-[var(--border-color)] bg-[var(--card-bg)] px-2 text-sm";

async function send(method: string, body?: unknown, query = "") {
  const res = await fetch(`/api/admin/teams${query}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.ok) return null;
  const data = await res.json().catch(() => null);
  return (data?.error as string) || "Nie udało się zapisać.";
}

function TeamCard({ team, reload }: { team: AdminTeam; reload: () => void }) {
  const [person, setPerson] = useState("");
  const [role, setRole] = useState<TeamRole>("member");
  const [links, setLinks] = useState({
    description: team.description ?? "",
    discord_url: team.discord_url ?? "",
    guidon_url: team.guidon_url ?? "",
  });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const run = async (p: Promise<string | null>) => {
    setSaved(false);
    const err = await p;
    setError(err);
    if (!err) reload();
    return !err;
  };

  return (
    <li className="glass flex flex-col gap-4 rounded-[var(--radius-card)] p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-2xl">{team.name} <span className="text-sm text-muted-foreground">{team.kind === "company" ? "firma" : "dział"}</span></h2>
        <span className="flex gap-4 text-sm">
          <Link href={`/team/${team.slug}`} className="underline">Hub</Link>
          {team.guidon_url && <Link href={`/admin/tasks?team=${team.id}`} className="underline">Zadania</Link>}
        </span>
      </div>
      <ul className="flex flex-wrap gap-2">
        {team.members.length === 0 && <li className="text-sm text-muted-foreground">Nikogo jeszcze nie ma.</li>}
        {team.members.map((m) => (
          <li key={m.profile_id} className="flex items-center gap-1 rounded-full border border-[var(--border-color)] py-1 pl-3 pr-1 text-sm">
            {m.username || (m.handle ? `@${m.handle}` : m.profile_id)}
            <span className="text-muted-foreground">· {ROLE_LABEL[m.role]}</span>
            <button
              type="button"
              aria-label={`Usuń ${m.username ?? m.profile_id}`}
              className="rounded-full p-1 hover:bg-[var(--card-bg)]"
              onClick={() => run(send("DELETE", undefined, `?team=${team.id}&profile=${encodeURIComponent(m.profile_id)}`))}
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run(send("POST", { teamId: team.id, person, role }))) setPerson("");
        }}
      >
        <label className="flex flex-col gap-1 text-sm">
          Osoba (@nazwa z profilu lub ID Discorda)
          <Input value={person} onChange={(e) => setPerson(e.target.value)} required className="w-64" />
        </label>
        <select value={role} onChange={(e) => setRole(e.target.value as TeamRole)} className={select} aria-label="Rola">
          <option value="member">Członek</option>
          <option value="lead">Prowadzi</option>
        </select>
        <Button type="submit" size="sm">Dodaj</Button>
      </form>
      <form
        className="grid gap-2 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run(send("PATCH", { teamId: team.id, ...links }))) setSaved(true);
        }}
      >
        <label className="flex flex-col gap-1 text-sm">
          Kanał głosowy na Discordzie
          <Input value={links.discord_url} placeholder="https://discord.com/channels/..." onChange={(e) => setLinks({ ...links, discord_url: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Tablica w Guidonie
          <Input value={links.guidon_url} placeholder="https://..." onChange={(e) => setLinks({ ...links, guidon_url: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1 text-sm sm:col-span-2">
          Opis
          <Input value={links.description} maxLength={500} onChange={(e) => setLinks({ ...links, description: e.target.value })} />
        </label>
        <div className="flex items-center gap-3">
          <Button type="submit" size="sm" variant="outline">Zapisz linki</Button>
          {saved && <span role="status" className="text-sm">Zapisane.</span>}
        </div>
      </form>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </li>
  );
}

export default function AdminTeamsPage() {
  const [teams, setTeams] = useState<AdminTeam[]>([]);
  const [state, setState] = useState<"loading" | "forbidden" | "missing" | "error" | "ready">("loading");

  const load = useCallback(() => {
    fetch("/api/admin/teams")
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) return setState("forbidden");
        if (!res.ok) return setState("error");
        const data = await res.json();
        if (data.missing) return setState("missing");
        setTeams(data.teams);
        setState("ready");
      })
      .catch(() => setState("error"));
  }, []);
  useEffect(load, [load]);

  if (state === "loading") return null;
  if (state === "forbidden") return <p className="mx-auto mt-20 max-w-md text-center">Ta strona jest dla administratorów.</p>;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 p-4 md:p-8">
      <header>
        <h1 className="flex items-center gap-3 text-4xl">
          <Briefcase className="size-8" aria-hidden /> Zespoły
        </h1>
        <p className="text-muted-foreground">
          Działy i firmy studia. Tylko dodane tu osoby widzą swój zespół na /team: ludzi, spotkania i linki.
        </p>
      </header>
      {state === "missing" ? (
        <p className="glass rounded-[var(--radius-card)] p-6">
          Zespoły jeszcze nie działają: uruchom src/db/rebuild-all.sql w Supabase SQL Editor.
        </p>
      ) : state === "error" ? (
        <p role="alert" className="text-destructive">Nie udało się wczytać zespołów.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {teams.map((t) => <TeamCard key={t.id} team={t} reload={load} />)}
        </ul>
      )}
    </div>
  );
}
