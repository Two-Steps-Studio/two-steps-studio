"use client";

import { useEffect, useState } from "react";
import { Shield } from "lucide-react";
import Link from "@/components/locale-link";
import { ADMIN_PANELS, type AdminOverview, type BotHealth } from "@/lib/admin-panels";
import { ADMIN_ICONS } from "@/components/admin/admin-icons";
import { cn } from "@/lib/utils";
import { SERVICE_LABELS, type ServiceState } from "@/lib/studio-status";

const HEALTH: Record<BotHealth, { label: string; dot: string }> = {
  online: { label: "Bot działa", dot: "bg-emerald-500" },
  stale: { label: "Bot nie odpowiada", dot: "bg-red-500" },
  unknown: { label: "Brak danych z bota", dot: "bg-[var(--text-muted)]" },
};

function timeAgo(iso: string | null) {
  if (!iso) return "nigdy";
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (min < 1) return "przed chwilą";
  if (min < 60) return `${min} min temu`;
  const h = Math.round(min / 60);
  return h < 48 ? `${h} godz. temu` : `${Math.round(h / 24)} dni temu`;
}

const SERVICE: Record<ServiceState, { dot: string; word: string }> = {
  ok: { dot: "bg-emerald-500", word: "działa" },
  down: { dot: "bg-red-500", word: "nie działa" },
  unknown: { dot: "bg-[var(--text-muted)]", word: "brak danych" },
};

// "od 3 godz." from an ISO time; the same steps as timeAgo.
function sinceText(iso: string | null) {
  if (!iso) return "";
  return `od ${timeAgo(iso).replace(/ temu$/, "")}`;
}

const dateText = (iso: string) => new Date(iso).toLocaleDateString("pl-PL", { day: "numeric", month: "short", year: "numeric" });

function Stat({ href, label, value, warn }: { href: string; label: string; value: number; warn?: boolean }) {
  return (
    <Link
      href={href}
      className="flex flex-col gap-1 rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] p-4 transition-colors hover:border-[var(--text)]"
    >
      <span className={cn("text-3xl font-bold tabular-nums", value === 0 ? "text-[var(--text-muted)]" : warn ? "text-red-600" : "text-[var(--text)]")}>
        {value}
      </span>
      <span className="text-sm text-[var(--text-muted)]">{label}</span>
    </Link>
  );
}

export default function AdminPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    fetch("/api/admin/overview")
      .then(async (res) => {
        if (!res.ok) return setDenied(true);
        setData(await res.json());
      })
      .catch(() => setDenied(true));
  }, []);

  if (denied) {
    return (
      <div className="mx-auto mt-20 flex max-w-md flex-col items-center gap-2 p-8 text-center">
        <Shield className="h-6 w-6" aria-hidden="true" />
        <h1 className="text-xl font-bold">Brak dostępu</h1>
        <p className="text-[var(--text-muted)]">Ta strona jest tylko dla administratorów.</p>
      </div>
    );
  }
  if (!data) return null;

  const health = HEALTH[data.bot.health];

  return (
    <div className="flex flex-col gap-8 pb-12">
      <header className="flex flex-col gap-1">
        <h1 className="text-4xl font-bold text-[var(--text)]">Pulpit</h1>
        <p className="text-[var(--text-muted)]">Co czeka na Ciebie i czy wszystko w studiu działa.</p>
      </header>

      {data.setup?.length > 0 && (
        <section aria-labelledby="setup" className="glass flex flex-col gap-3 rounded-[var(--radius-card)] border-l-4 border-l-[var(--color-dev)] p-5">
          <h2 id="setup" className="text-lg font-semibold">Do ustawienia</h2>
          <ul className="flex flex-col gap-3 text-sm">
            {data.setup.map((item) => (
              <li key={item.key} className="flex flex-col gap-0.5">
                <span className="font-semibold">
                  {item.href ? <Link href={item.href} className="hover:underline">{item.what}</Link> : item.what}
                </span>
                <span className="text-[var(--text-muted)]">
                  {item.fix.split("`").map((part, i) => (i % 2 ? <code key={i} className="rounded bg-[var(--card-bg)] px-1 text-[var(--text)]">{part}</code> : part))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="queue" className="flex flex-col gap-3">
        <h2 id="queue" className="text-lg font-semibold">Do zrobienia</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <Stat href="/admin/submissions" label="Nowe zgłoszenia współpracy" value={data.submissionsNew} warn />
          <Stat href="/admin/submissions" label="Rekrutacje do przejrzenia" value={data.recruitmentPending} warn />
          <Stat href="/admin/reports" label="Nowe zgłoszenia z gier" value={data.gameReportsNew} warn />
          <Stat href="/admin/moderation" label="Zgłoszenia do moderacji" value={data.reportsOpen} warn />
          <Stat href="/admin/bot" label="Otwarte tickety na Discordzie" value={data.ticketsOpen} />
        </div>
      </section>

      <section aria-labelledby="studio" className="flex flex-col gap-3">
        <h2 id="studio" className="text-lg font-semibold">Studio</h2>
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {data.studio.services.map((s) => (
            <li key={s.key} className="flex flex-col gap-1 rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] p-4">
              <span className="flex items-center gap-2 font-semibold">
                <span className={cn("h-2.5 w-2.5 rounded-full", SERVICE[s.state].dot)} aria-hidden="true" />
                {SERVICE_LABELS[s.key]}
              </span>
              <span className={cn("text-sm", s.state === "down" ? "font-semibold text-red-600" : "text-[var(--text-muted)]")}>
                {SERVICE[s.state].word} {s.state !== "unknown" && sinceText(s.since)}
              </span>
              {s.detail && <span className="text-xs tabular-nums text-[var(--text-muted)]">{s.detail}</span>}
            </li>
          ))}
        </ul>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link href="/download" className="flex flex-col gap-1 rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] p-4 transition-colors hover:border-[var(--text)]">
            <span className="font-semibold">Aplikacja desktop</span>
            <span className="text-sm text-[var(--text-muted)]">
              {data.studio.desktop ? `v${data.studio.desktop.version}, ${dateText(data.studio.desktop.releasedAt)}` : "Brak wydania albo GitHub nie odpowiada"}
            </span>
          </Link>
          <Link href="/records/plugins" className="flex flex-col gap-1 rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] p-4 transition-colors hover:border-[var(--text)]">
            <span className="font-semibold">Wtyczki VST</span>
            {data.studio.plugins?.length ? (
              <ul className="text-sm text-[var(--text-muted)]">
                {data.studio.plugins.map((p) => (
                  <li key={p.name}>{p.name} v{p.version}, {dateText(p.releasedAt)}, pobrań: {p.downloads}</li>
                ))}
              </ul>
            ) : (
              <span className="text-sm text-[var(--text-muted)]">{data.studio.plugins ? "Jeszcze nic nie wydano" : "Repo wtyczek nie jest podłączone"}</span>
            )}
          </Link>
        </div>
        {data.studio.guidon && data.studio.guidon.length > 0 && (
          <Link href="/admin/tasks" className="flex flex-col gap-2 rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] p-4 transition-colors hover:border-[var(--text)]">
            <span className="font-semibold">Otwarte zadania w Guidonie</span>
            <span className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-[var(--text-muted)]">
              {data.studio.guidon.map((g) => (
                <span key={g.team}>{g.team}: <strong className="tabular-nums text-[var(--text)]">{g.open ?? "?"}</strong></span>
              ))}
            </span>
          </Link>
        )}
        <p className="text-xs text-[var(--text-muted)]">
          Bot sprawdza to co 5 minut i pisze prywatnie, gdy coś padnie lub wróci. Kto dostaje alarmy: <Link href="/admin/bot" className="underline">Bot Discord, Ustawienia</Link>.
        </p>
      </section>

      <section aria-labelledby="bot" className="flex flex-col gap-3">
        <h2 id="bot" className="text-lg font-semibold">Discord</h2>
        <Link
          href="/admin/bot"
          className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] p-4 transition-colors hover:border-[var(--text)]"
        >
          <span className="flex items-center gap-2 font-semibold">
            <span className={cn("h-2.5 w-2.5 rounded-full", health.dot)} aria-hidden="true" />
            {health.label}
          </span>
          <span className="text-sm text-[var(--text-muted)]">Ostatni sygnał: {timeAgo(data.bot.recordedAt)}</span>
          <span className="text-sm text-[var(--text-muted)]">
            {data.bot.members} członków, {data.bot.online} online
          </span>
          {data.botCommandsFailed > 0 && (
            <span className="text-sm font-semibold text-red-600">
              {data.botCommandsFailed} nieudanych poleceń z panelu (24 h)
            </span>
          )}
        </Link>
      </section>

      <section aria-labelledby="panels" className="flex flex-col gap-3">
        <h2 id="panels" className="text-lg font-semibold">Panele</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {ADMIN_PANELS.filter((p) => p.href !== "/admin").map(({ href, icon, title, description }) => {
            const Icon = ADMIN_ICONS[icon];
            return (
              <Link
                key={href}
                href={href}
                className="flex gap-3 rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] p-4 transition-colors hover:border-[var(--text)]"
              >
                <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="flex flex-col gap-0.5">
                  <span className="font-semibold text-[var(--text)]">{title}</span>
                  <span className="text-sm text-[var(--text-muted)]">{description}</span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
