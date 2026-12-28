"use client";

import { Activity, Users, Clock } from "lucide-react";

interface SidebarStatsProps {
  translations: any;
  stats: {
    online_users: number;
    total_members: number;
    total_voice_minutes: number;
  };
}

// Same combined Discord+website stat the homepage widget shows (see
// discord-stats-live.tsx) - duplicated rather than imported since it's a
// trivial pure formatter.
function formatVoiceTime(minutes: number): string {
  const hours = minutes / 60;
  if (hours < 24) return `${hours < 10 ? hours.toFixed(1) : Math.round(hours)}h`;
  return `${Math.floor(hours / 24)}d`;
}

export function SidebarStats({ translations, stats }: SidebarStatsProps) {
  // Only numbers we actually have: a column of zeros says "nobody is here".
  const rows = [
    { icon: Users, label: translations.home.totalMembers, count: stats.total_members || 0, value: (stats.total_members || 0).toLocaleString() },
    { icon: Activity, label: translations.nav.online, count: stats.online_users || 0, value: (stats.online_users || 0).toString() },
    { icon: Clock, label: translations.nav.voiceTimeShort, count: stats.total_voice_minutes || 0, value: formatVoiceTime(stats.total_voice_minutes || 0) },
  ].filter((row) => row.count > 0);

  if (rows.length === 0) return null;

  return (
    // Only where it fits whole under the menu: half a list looks broken.
    <dl className="mx-3 mb-4 space-y-2 border-t border-[var(--border-color)] px-3 pt-4 [@media(max-height:1099px)]:hidden">
      {rows.map(({ icon: Icon, label, value }) => (
        <div key={label} className="flex items-center gap-3 text-[0.8125rem]">
          <Icon size={14} className="shrink-0 text-[var(--text-muted)]" aria-hidden />
          <dt className="min-w-0 flex-1 truncate text-[var(--text-muted)]">{label}</dt>
          <dd className="font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
