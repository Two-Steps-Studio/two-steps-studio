"use client";

import { useState } from "react";
import { useLanguage } from "@/hooks/use-translation";
import { toProxiedAvatarUrl } from "@/lib/discord-avatar";
import { intlLocale } from "@/lib/i18n";
import type { LeaderUser } from "./types";

export function Leaderboard({ title, users, valueKey }: { title: string; users: LeaderUser[]; valueKey: "level" | "money" }) {
  const { t, language } = useLanguage();
  return (
    <section aria-label={title} className="glass rounded-[var(--radius-card)] p-6 md:p-8">
      <h3 className="text-2xl">{title}</h3>
      {users.length === 0 && <p className="mt-4 text-lg text-muted-foreground">{t.dashboard.noData}</p>}
      <ol className="mt-2 divide-y divide-[var(--border-color)]">
        {users.map((u, i) => (
          <li key={u.id} className="flex items-center gap-4 py-4">
            <span className="w-6 shrink-0 font-display text-2xl">{i + 1}</span>
            <LeaderAvatar user={u} />
            <span className="min-w-0 flex-1 truncate text-xl font-semibold">{u.username || t.dashboard.unknown}</span>
            <span className="text-xl font-semibold tabular-nums">{(u[valueKey] ?? 0).toLocaleString(intlLocale(language))}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function LeaderAvatar({ user }: { user: LeaderUser }) {
  const { t } = useLanguage();
  const [broken, setBroken] = useState(false);
  return (
    <span className="relative size-11 shrink-0">
      {user.avatar_url && !broken ? (
        <img src={toProxiedAvatarUrl(user.avatar_url)} alt="" className="size-11 rounded-full object-cover" onError={() => setBroken(true)} />
      ) : (
        <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-full bg-ocean-bg font-bold text-ocean-ink">
          {user.username?.[0]?.toUpperCase()}
        </span>
      )}
      {user.online && (
        <span className="absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full border-2 border-[var(--card-bg)] bg-films-art">
          <span className="sr-only">{t.dashboard.online}</span>
        </span>
      )}
    </span>
  );
}
