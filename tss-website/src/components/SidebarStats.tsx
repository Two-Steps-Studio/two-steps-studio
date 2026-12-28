interface SidebarStatsProps {
  translations: any;
  /** null until the first answer: its place is kept, so the menu does not jump. */
  stats: {
    online_users: number;
    total_members: number;
    total_voice_minutes: number;
  } | null;
}

// Same combined Discord+website stat the homepage widget shows (see
// discord-stats-live.tsx) - duplicated rather than imported since it's a
// trivial pure formatter.
function formatVoiceTime(minutes: number): string {
  const hours = minutes / 60;
  if (hours < 24) return `${hours < 10 ? hours.toFixed(1) : Math.round(hours)}h`;
  return `${Math.floor(hours / 24)}d`;
}

/** The community in numbers, in one line at the top of the menu. */
export function SidebarStats({ translations, stats }: SidebarStatsProps) {
  if (!stats) return <div className="mx-3 mb-3 h-[3.75rem] shrink-0" aria-hidden />;

  // Only numbers we actually have: a row of zeros says "nobody is here".
  const cells = [
    { label: translations.home.totalMembers, count: stats.total_members, value: stats.total_members.toLocaleString() },
    { label: translations.nav.online, count: stats.online_users, value: String(stats.online_users) },
    { label: translations.nav.voiceTimeShort, count: stats.total_voice_minutes, value: formatVoiceTime(stats.total_voice_minutes) },
  ].filter((cell) => cell.count > 0);

  if (cells.length === 0) return null;

  return (
    <dl className="mx-3 mb-3 flex h-[3.75rem] shrink-0 items-center divide-x divide-[var(--border-color)] rounded-xl border border-[var(--border-color)]">
      {cells.map(({ label, value }) => (
        <div key={label} className="flex min-w-0 flex-1 flex-col-reverse items-center">
          <dt className="max-w-full truncate px-1 text-[0.6875rem] text-[var(--text-muted)]">{label}</dt>
          <dd className="text-base font-bold leading-tight tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
