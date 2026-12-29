"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Pause, Play } from "lucide-react";
import Link from "@/components/locale-link";
import { ActivityFeed } from "@/components/dashboard/ActivityFeed";
import { Leaderboard } from "@/components/dashboard/Leaderboard";
import type { ActivityEvent, LeaderUser, OnlinePoint, Stats } from "@/components/dashboard/types";
import { useLanguage } from "@/hooks/use-translation";
import { intlLocale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// recharts is big and only this screen's first view needs it.
const OnlineChart = dynamic(() => import("@/components/dashboard/OnlineChart").then((m) => m.OnlineChart), {
  ssr: false,
  loading: () => <div className="glass h-[452px] rounded-[var(--radius-card)] md:h-[484px]" />,
});

interface Bucket {
  t: string;
  total: number;
  discord_online?: number;
}

const VIEWS = ["chart", "ranking", "live"] as const;
const ROTATE_MS = 15_000;
// A screen that hangs on a TV all day: once a minute is fresh enough and
// halves the load on the database compared with 30 s.
const POLL_MS = 60_000;

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url);
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

function formatVoiceTime(minutes: number): string {
  const hours = minutes / 60;
  if (hours < 24) return `${hours < 10 ? hours.toFixed(1) : Math.round(hours)} h`;
  return `${Math.floor(hours / 24)} d`;
}

/** The studio's live screen (/dashboard): made for a TV, so it covers the
 *  site's own header and menu and changes views by itself. */
export default function DashboardPage() {
  const { t, language } = useLanguage();
  const d = t.dashboard;
  const locale = intlLocale(language);
  const [stats, setStats] = useState<Stats | null>(null);
  const [history, setHistory] = useState<Bucket[]>([]);
  const [leaders, setLeaders] = useState<{ byLevel?: LeaderUser[]; byMoney?: LeaderUser[] }>({});
  const [activity, setActivity] = useState<ActivityEvent[]>([]);
  // Set on mount: the server has no time that would match the visitor's.
  const [now, setNow] = useState<Date | null>(null);
  const [view, setView] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const rotate = setInterval(() => setView((v) => (v + 1) % VIEWS.length), ROTATE_MS);
    return () => clearInterval(rotate);
  }, [paused]);

  useEffect(() => {
    setNow(new Date());
    const tick = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    let cancelled = false;
    // A source that fails keeps the numbers it showed last.
    const load = async () => {
      const [newStats, newHistory, newLeaders, newActivity] = await Promise.all([
        getJson<Stats>("/api/stats"),
        getJson<{ buckets?: Bucket[] }>("/api/site-stats-history"),
        getJson<{ byLevel?: LeaderUser[]; byMoney?: LeaderUser[] }>("/api/dashboard-leaderboard"),
        getJson<{ events?: ActivityEvent[] }>("/api/dashboard-activity"),
      ]);
      if (cancelled) return;
      if (newStats) setStats(newStats);
      if (newHistory?.buckets) setHistory(newHistory.buckets);
      if (newLeaders) setLeaders(newLeaders);
      if (newActivity?.events) setActivity(newActivity.events);
    };
    void load();
    const interval = setInterval(load, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  // `total` counts website sessions only; with Discord added the line means
  // the same as the "Online" number above it.
  const points: OnlinePoint[] = history.map((b) => ({
    time: new Date(b.t).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }),
    online: b.total + (b.discord_online || 0),
  }));

  const tiles = [
    { label: d.members, value: stats?.total_members, tile: "bg-ocean-bg text-ocean-ink" },
    { label: d.online, value: stats?.online_users, tile: "bg-films-bg text-films-ink" },
    { label: d.voice, value: stats && formatVoiceTime(stats.total_voice_minutes), tile: "bg-records-bg text-records-ink" },
    { label: d.messagesToday, value: stats?.messages_today, tile: "bg-dev-bg text-dev-ink" },
  ];

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-paper text-ink">
      <div className="mx-auto flex min-h-full max-w-[1800px] flex-col gap-6 p-5 md:gap-8 md:p-10">
        <header className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-b-2 border-[var(--text)] pb-6">
          <div className="flex items-center gap-4">
            <Link href="/" aria-label={d.back} className="shrink-0 rounded-xl">
              <Image src="/assets/Logo/Glowne/Two Steps Studio Bez Tła.png" alt="" width={80} height={80} className="size-14 object-contain md:size-20" />
            </Link>
            <div>
              <h1 className="headline text-3xl md:text-5xl">Two Steps Studio</h1>
              {stats && (
                <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-muted-foreground md:text-base">
                  <span aria-hidden="true" className={cn("size-2.5 rounded-full", stats.bot_online ? "bg-films-art" : "bg-games-art")} />
                  {stats.bot_online ? d.botOnline : d.botOffline}
                </p>
              )}
            </div>
          </div>
          <div className="md:text-right">
            <p className="font-display text-4xl leading-none tabular-nums md:text-6xl">{now ? now.toLocaleTimeString(locale) : "--:--:--"}</p>
            <p className="mt-2 text-muted-foreground md:text-lg">
              {now?.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })}
            </p>
          </div>
        </header>

        <dl className="grid grid-cols-2 gap-3 md:gap-5 lg:grid-cols-4">
          {tiles.map(({ label, value, tile }) => (
            <div key={label} className={cn("flex flex-col-reverse justify-end gap-2 rounded-[var(--radius-card)] p-5 md:p-7", tile)}>
              <dt className="font-semibold md:text-lg">{label}</dt>
              <dd className="font-display text-4xl leading-none tabular-nums md:text-7xl">{value ?? "-"}</dd>
            </div>
          ))}
        </dl>

        <div className="flex items-center gap-1 md:gap-2">
          {VIEWS.map((v, i) => (
            <button
              key={v}
              type="button"
              aria-pressed={i === view}
              onClick={() => {
                setView(i);
                setPaused(true);
              }}
              className={cn(
                "h-11 whitespace-nowrap rounded-xl px-3 font-semibold transition-colors md:px-4",
                i === view ? "bg-[var(--text)] text-[var(--bg)]" : "hover:bg-[var(--surface-hover)]"
              )}
            >
              {d.views[v]}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPaused(!paused)}
            aria-label={paused ? d.resume : d.pause}
            title={paused ? d.resume : d.pause}
            className="ml-auto flex size-11 items-center justify-center rounded-xl hover:bg-[var(--surface-hover)]"
          >
            {paused ? <Play className="size-5" aria-hidden="true" /> : <Pause className="size-5" aria-hidden="true" />}
          </button>
        </div>

        <section aria-label={d.views[VIEWS[view]]}>
          {VIEWS[view] === "chart" && <OnlineChart data={points} />}
          {VIEWS[view] === "ranking" && (
            <div className="grid gap-5 lg:grid-cols-2">
              <Leaderboard title={d.topLevel} users={leaders.byLevel ?? []} valueKey="level" />
              <Leaderboard title={d.topMoney} users={leaders.byMoney ?? []} valueKey="money" />
            </div>
          )}
          {VIEWS[view] === "live" && <ActivityFeed events={activity} />}
        </section>
      </div>
    </div>
  );
}
