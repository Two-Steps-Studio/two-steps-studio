import type { ReactNode } from "react";
import { Lock, MessageSquare, Mic, Trophy } from "lucide-react";
import AvatarFrame from "@/components/AvatarFrame";
import { DiscordRolesPanel } from "@/components/DiscordRolesPanel";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { ISLAND_THEME, islandArt } from "@/components/projects/island-theme";
import { RARITY_COLOR, statForRequirement, type Achievement } from "@/lib/achievements";
import type { Locale } from "@/lib/i18n";
import { formatDate } from "@/lib/journal";
import { levelFromXp } from "@/lib/level";
import { BACKGROUND_OPTIONS } from "@/lib/profile-backgrounds";
import type { PublicProfile } from "@/lib/profiles-data";
import type { Project } from "@/lib/projects";
import { messages } from "@/locales";
import { cn } from "@/lib/utils";

export function PublicProfileView({
  profile,
  projects,
  achievements,
  nickColor,
  lang,
  actions,
  children,
}: {
  profile: PublicProfile;
  projects: Project[];
  achievements: Achievement[];
  nickColor: string | null;
  lang: Locale;
  /** Follow button for the visitor. */
  actions?: ReactNode;
  /** The person's community posts. */
  children?: ReactNode;
}) {
  const t = messages[lang].publicProfile;
  const theme = ISLAND_THEME[profile.profile_island] ?? ISLAND_THEME.studio;
  const name = profile.username || profile.handle;
  const { level, nextLevelXp, progress } = levelFromXp(profile.xp ?? 0);
  // A bought background (shop cosmetic) wins over the island banner.
  const background = profile.background && BACKGROUND_OPTIONS.includes(profile.background) ? profile.background : null;
  const roles = Array.isArray(profile.discord_roles) ? profile.discord_roles : [];

  return (
    <div className="flex flex-col gap-8">
      <header className="glass overflow-hidden rounded-[var(--radius-card)]">
        <div className={cn("relative h-40 overflow-hidden md:h-56", theme.bg)}>
          {background ? (
            <img
              src={`/assets/discord/backgrounds/${encodeURIComponent(background)}.png`}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            <img
              src={islandArt(profile.profile_island)}
              alt=""
              aria-hidden="true"
              className="absolute right-4 top-3 h-[180%] w-auto md:right-12"
            />
          )}
        </div>
        <div className="flex flex-col gap-5 px-6 pb-6 md:flex-row md:items-end md:px-10">
          <div className="relative -mt-14 h-28 w-28 shrink-0 md:-mt-16 md:h-32 md:w-32">
            <AvatarFrame frameId={profile.equipped_frame ?? undefined} />
            {profile.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt=""
                className="h-full w-full rounded-full border-4 border-[var(--card-bg)] object-cover"
              />
            ) : (
              <span
                className={cn(
                  "flex h-full w-full items-center justify-center rounded-full border-4 border-[var(--card-bg)] text-4xl font-bold",
                  theme.bg,
                  theme.ink
                )}
                aria-hidden="true"
              >
                {name[0]?.toUpperCase()}
              </span>
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            {/* nickColor is a validated #hex from the shop item. */}
            <h1 className="truncate text-3xl tracking-tight md:text-5xl" style={nickColor ? { color: nickColor } : undefined}>
              {name}
            </h1>
            <p className="text-sm text-muted-foreground">@{profile.handle}</p>
            {roles.length > 0 && <DiscordRolesPanel discordRoles={roles} />}
            {actions && <div className="mt-2">{actions}</div>}
          </div>
          <div className="w-full md:w-64">
            <div className="mb-1 flex items-baseline justify-between text-sm">
              <span className="font-semibold">
                {t.level} {level}
              </span>
              <span className="text-muted-foreground">
                {profile.xp ?? 0} / {Math.round(nextLevelXp)} XP
              </span>
            </div>
            <div
              className="h-2.5 overflow-hidden rounded-full bg-[var(--surface-hover)]"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress * 100)}
              aria-label={`${t.level} ${level}`}
            >
              <div className={cn("h-full rounded-full bg-current", theme.ink)} style={{ width: `${progress * 100}%` }} />
            </div>
          </div>
        </div>
      </header>

      {profile.show_projects && (
        <section aria-labelledby="profile-projects" className="flex flex-col gap-4">
          <h2 id="profile-projects" className="text-2xl">{t.projects}</h2>
          {projects.length > 0 ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((p) => (
                <ProjectCard key={p.id} project={p} lang={lang} />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t.noProjects}</p>
          )}
        </section>
      )}

      {children}

      {profile.show_stats && (
        <section aria-labelledby="profile-stats" className="glass rounded-[var(--radius-card)] p-6">
          <h2 id="profile-stats" className="mb-4 text-2xl">{t.stats}</h2>
          <dl className="grid gap-4 sm:grid-cols-3">
            <Stat icon={<MessageSquare size={18} />} label={t.messages} value={(profile.total_messages ?? 0).toLocaleString(lang)} />
            <Stat icon={<Mic size={18} />} label={t.voice} value={(profile.total_voice_minutes ?? 0).toLocaleString(lang)} />
            {profile.joined_at && (
              <Stat icon={<Trophy size={18} />} label={t.joined} value={formatDate(profile.joined_at, lang)} />
            )}
          </dl>
        </section>
      )}

      {profile.show_achievements && achievements.length > 0 && (
        <section aria-labelledby="profile-achievements" className="flex flex-col gap-4">
          <h2 id="profile-achievements" className="text-2xl">{t.achievements}</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {achievements.map((a) => {
              const unlocked =
                statForRequirement(a.requirement_type, { ...profile, level, total_messages: profile.total_messages ?? 0, total_voice_minutes: profile.total_voice_minutes ?? 0 }) >=
                (a.requirement_value || 1);
              const color = RARITY_COLOR[a.rarity] || RARITY_COLOR.common;
              return (
                <li
                  key={a.id}
                  className={cn("glass flex items-center gap-3 rounded-2xl p-4", !unlocked && "opacity-45 grayscale")}
                >
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full"
                    style={{ backgroundColor: `${color}22`, color }}
                    aria-hidden="true"
                  >
                    {a.image_url ? <img src={a.image_url} alt="" className="h-full w-full object-cover" /> : <Trophy size={18} />}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="flex items-center gap-1.5 truncate text-sm font-semibold">
                      {a.name}
                      {!unlocked && <Lock size={11} aria-hidden="true" />}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">{a.description}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-[var(--surface)] p-4">
      <span className="text-muted-foreground" aria-hidden="true">{icon}</span>
      <div className="flex flex-col">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="text-lg font-semibold">{value}</dd>
      </div>
    </div>
  );
}
