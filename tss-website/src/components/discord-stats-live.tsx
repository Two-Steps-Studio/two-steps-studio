"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Users, Clock, IdCard } from "lucide-react";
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
          if (data && !data.error) {
            setStats(data);
          }
        })
        .catch((err) => console.error("Error fetching stats:", err));
    }, []);

    // A row of zeros says "nobody is here" - show only the numbers we have.
    const items = stats ? [
      { label: t.home.totalMembers, count: stats.total_members || 0, value: (stats.total_members || 0).toLocaleString(), icon: IdCard, color: "var(--color-ocean-ink)", tint: "bg-ocean-bg" },
      { label: t.home.onlineNow, count: stats.online_users || 0, value: (stats.online_users || 0).toLocaleString(), icon: Users, color: "var(--color-dev-ink)", tint: "bg-dev-bg" },
      { label: t.home.voiceTime, count: stats.total_voice_minutes || 0, value: formatVoiceTime(stats.total_voice_minutes || 0), icon: Clock, color: "var(--color-records-ink)", tint: "bg-records-bg" },
    ].filter((item) => item.count > 0) : [];

    if (items.length === 0) return null;

    return (
      <div className={`grid grid-cols-1 gap-8 w-full ${items.length === 3 ? "md:grid-cols-3" : items.length === 2 ? "md:grid-cols-2" : ""}`}>
        {items.map((item, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, scale: 0.9 }}
          whileInView={{ opacity: 1, scale: 1 }}
          transition={{ delay: i * 0.1 }}
          className={`relative overflow-hidden rounded-[2.5rem] p-8 flex flex-col items-center md:items-start group border-2 border-[var(--text)] transition-transform hover:-translate-y-1 ${item.tint}`}
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="p-3 rounded-2xl bg-[var(--card-bg)]">
              <item.icon size={24} style={{ color: item.color }} />
            </div>
            <span className="text-[0.625rem] font-black uppercase tracking-[0.2em] opacity-70">{item.label}</span>
          </div>
          <span className="text-5xl font-black tracking-tighter">{item.value}</span>
          <div className="absolute -bottom-2 -right-2 opacity-[0.06] group-hover:opacity-[0.1] transition-opacity">
            <item.icon size={120} />
          </div>
        </motion.div>
      ))}
    </div>
  );
}
