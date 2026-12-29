"use client";

import { LogOut, MessageSquare, ShoppingBag, TrendingUp, UserPlus, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/hooks/use-translation";
import { intlLocale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { ActivityEvent } from "./types";

const LOOK: Record<ActivityEvent["type"], { icon: LucideIcon; tile: string }> = {
  join: { icon: UserPlus, tile: "bg-films-bg text-films-ink" },
  leave: { icon: LogOut, tile: "bg-[var(--surface-hover)] text-muted-foreground" },
  level_up: { icon: TrendingUp, tile: "bg-dev-bg text-dev-ink" },
  purchase: { icon: ShoppingBag, tile: "bg-records-bg text-records-ink" },
  message: { icon: MessageSquare, tile: "bg-ocean-bg text-ocean-ink" },
};

function relativeTime(iso: string, locale: string): string {
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" });
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 60) return format.format(-minutes, "minute");
  if (minutes < 24 * 60) return format.format(-Math.floor(minutes / 60), "hour");
  return format.format(-Math.floor(minutes / (24 * 60)), "day");
}

export function ActivityFeed({ events }: { events: ActivityEvent[] }) {
  const { t, language } = useLanguage();
  const d = t.dashboard;
  return (
    <div className="glass rounded-[var(--radius-card)] px-6 py-2 md:px-8 md:py-4">
      {events.length === 0 && <p className="py-4 text-lg text-muted-foreground">{d.noActivity}</p>}
      <ul className="divide-y divide-[var(--border-color)]">
        {events.map((e, i) => {
          const { icon: Icon, tile } = LOOK[e.type] ?? LOOK.message;
          // The bot writes details in Polish: "[załącznik]" for a file, "poziom 5".
          const quote = e.type !== "message" ? null : e.detail === "[załącznik]" ? d.attachment : e.detail;
          const detail = e.type === "level_up" ? e.detail?.replace(/^poziom/, d.level) : e.detail;
          return (
            <li key={`${e.created_at}-${i}`} className="flex items-start gap-4 py-4">
              <span aria-hidden="true" className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl", tile)}>
                <Icon className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="break-words text-lg md:text-xl">
                  <span className="font-semibold">{e.username}</span>{" "}
                  <span className="text-muted-foreground">
                    {d.events[e.type]} {e.type !== "message" && detail}
                  </span>
                </p>
                {quote && <p className="mt-1 line-clamp-2 break-words text-base text-muted-foreground md:text-lg">{quote}</p>}
              </div>
              <time dateTime={e.created_at} className="mt-1 shrink-0 text-sm tabular-nums text-muted-foreground">
                {relativeTime(e.created_at, intlLocale(language))}
              </time>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
