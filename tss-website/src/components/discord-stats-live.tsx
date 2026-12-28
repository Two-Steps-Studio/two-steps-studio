"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/hooks/use-translation";

interface Stats {
  online_users: number;
  total_members: number;
  total_voice_minutes: number;
}

// Discord + website combined, see db/migrations/add-unified-stats.sql.
function formatVoiceTime(minutes: number): string {
  const hours = minutes / 60;
  if (hours < 24) return `${hours < 10 ? hours.toFixed(1) : Math.round(hours)} h`;
  return `${Math.floor(hours / 24)} d`;
}

export function DiscordStatsLive() {
  const { t } = useLanguage();
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    fetch("/api/stats")
      .then((res) => res.json())
      .then((data) => {
        if (data && !data.error) setStats(data);
      })
      .catch((err) => console.error("Error fetching stats:", err));
  }, []);

  if (!stats) return null;
  // A row of zeros says "nobody is here" - show only the numbers we have.
  const items = [
    { label: t.home.totalMembers, count: stats.total_members || 0, value: (stats.total_members || 0).toLocaleString() },
    { label: t.home.onlineNow, count: stats.online_users || 0, value: (stats.online_users || 0).toLocaleString() },
    { label: t.home.voiceTime, count: stats.total_voice_minutes || 0, value: formatVoiceTime(stats.total_voice_minutes || 0) },
  ].filter((item) => item.count > 0);
  if (items.length === 0) return null;

  return (
    <dl className="flex flex-wrap gap-x-10 gap-y-4">
      {items.map((item) => (
        <div key={item.label} className="flex flex-col-reverse">
          <dt className="text-sm font-medium">{item.label}</dt>
          <dd className="font-display text-4xl leading-tight tabular-nums md:text-5xl">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
