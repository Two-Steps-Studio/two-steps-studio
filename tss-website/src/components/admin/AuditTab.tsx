"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AUDIT_KINDS, type AuditKind } from "@/lib/admin-audit";
import { PROFILE_REASONS, type ProfileReason } from "@/lib/profile-moderation";
import { BOT_COMMAND_LABELS, type BotCommandType } from "@/lib/bot-commands";

type Entry = {
  id: number;
  actor: string;
  action: string;
  target: string | null;
  target_name: string | null;
  detail: Record<string, unknown>;
  created_at: string;
};

const FIELD_LABELS: Record<string, string> = {
  money: "kasa", bank: "bank", level: "poziom", xp: "XP",
  vip_status: "VIP", svip_status: "SVIP", mvip_status: "MVIP",
};

// /admin/members, /admin/teams and the bot writing back role changes made on Discord.
const MEMBER_LABELS: Record<string, string> = {
  "member.admit": "przyjął(ęła) do studia",
  "member.team_set": "dodał(a) do działu",
  "member.team_remove": "usunął(ęła) z działu",
  "member.role_set": "zmienił(a) rolę strony",
  "member.leave": "wypisał(a) ze studia",
  "member.discord_sync": "Discord: zmiana ról przeniesiona na stronę",
  "recruitment.application": "zmienił(a) zgłoszenie rekrutacyjne",
  "recruitment.role.create": "dodał(a) ogłoszenie rekrutacyjne",
  "recruitment.role.update": "zmienił(a) ogłoszenie rekrutacyjne",
  "recruitment.role.delete": "usunął(ęła) ogłoszenie rekrutacyjne",
  "profile.moderate": "zmienił(a) nick lub usunął(ęła) profilowe",
  "profile.unlock": "zdjął(ęła) blokadę nicku i profilowego",
  "role_mapping.add": "przypisał(a) rolę Discorda",
  "role_mapping.remove": "usunął(ęła) przypisanie roli Discorda",
  "role_mapping.synced": "Discord: połączył osoby z rolą",
  "team.member.set": "dodał(a) do zespołu",
  "team.member.remove": "usunął(ęła) z zespołu",
  "team.update": "zmienił(a) linki zespołu",
  "guidon.task.create": "dodał(a) zadanie w Guidonie",
  "guidon.task.from_report": "zrobił(a) zadanie ze zgłoszenia z gry",
  "guidon.task.status": "przeniósł(a) zadanie w Guidonie",
  "economy.adjust": "poprawił(a) ekonomię",
  "economy.revert": "cofnął(ęła) korektę ekonomii",
  "event.create": "dodał(a) event",
  "event.delete": "usunął(ęła) event",
  "release.desktop.build": "zaczął(ęła) budować aplikację desktopową",
  "release.desktop.publish": "opublikował(a) aplikację desktopową",
  "release.plugins.publish": "opublikował(a) wtyczkę",
  "page.create": "dodał(a) stronę projektu",
  "page.update": "zmienił(a) stronę projektu",
  "page.show": "pokazał(a) stronę projektu",
  "page.hide": "ukrył(a) stronę projektu",
  "page.delete": "usunął(ęła) stronę projektu",
  "pipeline.run": "uruchomił(a) pipeline",
  "pipeline.rerun": "ponowił(a) nieudane zadania pipeline'u",
  "pipeline.cancel": "zatrzymał(a) pipeline",
  "pipeline.enable": "włączył(a) pipeline",
  "pipeline.disable": "wyłączył(a) pipeline",
  "pipeline.propose": "zaproponował(a) zmianę pipeline'u",
};

function describe(e: Entry): string {
  if (MEMBER_LABELS[e.action]) return `${MEMBER_LABELS[e.action]}${e.target ? `: ${e.target_name ?? e.target}` : ""}`;
  if (e.action === "user.update") return `zmienił(a) usera ${e.target_name ?? e.target}`;
  if (e.action === "bot.settings") return "zmienił(a) ustawienia bota";
  if (e.action === "bot.cancel") return "anulował(a) zaplanowane ogłoszenie";
  const type = e.action.replace(/^bot\./, "") as BotCommandType;
  const label = BOT_COMMAND_LABELS[type] ?? e.action;
  return type.startsWith("mod_") ? `${label}: ${e.target_name ?? e.target}` : `${label} na kanał ${e.target}`;
}

const show = (v: unknown) => (v === true ? "tak" : v === false ? "nie" : v == null || v === "" ? "-" : String(v));

function details(e: Entry): string[] {
  if (e.action === "user.update" || e.action === "bot.settings") {
    return Object.entries(e.detail).map(([key, v]) => {
      const [before, after] = Array.isArray(v) ? v : [null, v];
      return `${FIELD_LABELS[key] ?? key}: ${show(before)} → ${show(after)}`;
    });
  }
  if (e.action === "profile.moderate") {
    const { username, avatar_removed, reason, note } = e.detail as { username?: [string | null, string]; avatar_removed?: boolean; reason: ProfileReason; note?: string | null };
    return [
      username && `nick: ${show(username[0])} → ${show(username[1])}`,
      avatar_removed && "usunięte profilowe",
      `powód: ${PROFILE_REASONS[reason] ?? reason}`,
      note,
    ].filter(Boolean) as string[];
  }
  const { reason, minutes, title, prize } = e.detail as Record<string, string | number | undefined>;
  return [title, prize, reason && `powód: ${reason}`, minutes && `${minutes} min`].filter(Boolean) as string[];
}

const select = "h-9 rounded-md border border-[var(--border-color)] bg-[var(--card-bg)] px-2 text-sm";

export default function AuditTab() {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [kind, setKind] = useState<AuditKind | "">("");
  const [who, setWho] = useState("");
  const [filter, setFilter] = useState({ kind: "", who: "" });

  useEffect(() => {
    const params = new URLSearchParams(Object.entries(filter).filter(([, v]) => v));
    fetch(`/api/admin/audit${params.size ? `?${params}` : ""}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.json();
        setEntries(data.entries || []);
        setMissing(!!data.missing);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, [filter]);

  const filters = (
    <form
      className="mb-3 flex flex-wrap items-center gap-2"
      onSubmit={(e) => { e.preventDefault(); setFilter({ kind, who: who.trim() }); }}
    >
      <select
        value={kind}
        aria-label="Rodzaj zmian"
        className={select}
        onChange={(e) => { const k = e.target.value as AuditKind | ""; setKind(k); setFilter({ kind: k, who: who.trim() }); }}
      >
        <option value="">Wszystkie zmiany</option>
        {Object.entries(AUDIT_KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
      </select>
      <Input value={who} onChange={(e) => setWho(e.target.value)} placeholder="Osoba: nick albo @nazwa (Enter)" aria-label="Osoba" className="h-9 w-64" />
    </form>
  );

  if (failed) return <p className="text-sm text-red-600">Nie udało się wczytać dziennika.</p>;
  if (!entries) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="animate-spin" size={22} aria-label="Wczytywanie" />
      </div>
    );
  }
  if (missing) {
    return (
      <p className="rounded-2xl border border-[var(--border-color)] p-4 text-sm">
        Dziennika nie ma jeszcze w bazie - wklej <code>src/db/rebuild-all.sql</code> w Supabase SQL Editor.
      </p>
    );
  }

  return (
    <>
    {filters}
    <Card>
      <CardContent className="divide-y divide-[var(--border-color)] p-0">
        {entries.length === 0 && (
          <p className="p-4 text-sm text-[var(--text-muted)]">
            {filter.kind || filter.who ? "Nic nie pasuje do filtra." : "Jeszcze nikt nic nie zmienił."}
          </p>
        )}
        {entries.map((e) => (
          <div key={e.id} className="flex flex-col gap-1 p-4 text-sm sm:flex-row sm:gap-4">
            <time dateTime={e.created_at} className="shrink-0 text-xs text-[var(--text-muted)] sm:w-32">
              {new Date(e.created_at).toLocaleString("pl-PL", { dateStyle: "short", timeStyle: "short" })}
            </time>
            <div className="min-w-0">
              <p><span className="font-semibold">{e.actor}</span> {describe(e)}</p>
              {details(e).length > 0 && (
                <p className="break-words text-xs text-[var(--text-muted)]">{details(e).join(" · ")}</p>
              )}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
    </>
  );
}
