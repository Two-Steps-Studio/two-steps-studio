import type { ReactNode } from "react";
import { Lock, MessageSquare, Mic, Trophy } from "lucide-react";
import { ProfileHeader } from "@/components/profile/ProfileHeader";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { RARITY_COLOR, achievementText, statForRequirement, type Achievement } from "@/lib/achievements";
import type { Locale } from "@/lib/i18n";
import { formatDate } from "@/lib/journal";
import { levelFromXp } from "@/lib/level";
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
  const name = profile.username || profile.handle;
  const { level } = levelFromXp(profile.xp ?? 0);

  return (
    <div className="flex flex-col gap-8">
      <ProfileHeader profile={profile} name={name} nickColor={nickColor} lang={lang}>
        {actions}
      </ProfileHeader>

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
        <section aria-labelledby="profile-stats" className="flex flex-col gap-4">
          <h2 id="profile-stats" className="text-2xl">{t.stats}</h2>
          <dl className="grid gap-x-8 sm:grid-cols-3">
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
              const text = achievementText(a, lang);
              return (
                <li
                  key={a.id}
                  className={cn("glass flex items-center gap-3 rounded-2xl p-4", !unlocked && "opacity-75 grayscale")}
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
                      {text.name}
                      {!unlocked && <Lock size={11} aria-hidden="true" />}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">{text.description}</span>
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
    <div className="flex items-center justify-between gap-3 border-t-2 border-[var(--text)] py-4 sm:flex-col-reverse sm:items-start sm:justify-end">
      <dt className="flex items-center gap-2 text-sm text-muted-foreground">
        <span aria-hidden="true">{icon}</span>
        {label}
      </dt>
      <dd className="text-2xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}
