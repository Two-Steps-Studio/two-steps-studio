import Image from "next/image";
import { smallAvatarUrl } from "@/lib/discord-avatar";
import type { ReactNode } from "react";
import AvatarFrame from "@/components/AvatarFrame";
import { DiscordRolesPanel } from "@/components/DiscordRolesPanel";
import { ISLAND_THEME, islandArt } from "@/components/projects/island-theme";
import type { Island } from "@/lib/projects";
import { levelFromXp } from "@/lib/level";
import { BACKGROUND_OPTIONS } from "@/lib/profile-backgrounds";
import type { LocaleMessages } from "@/locales";
import { cn } from "@/lib/utils";

export interface ProfileHeaderData {
  handle?: string | null;
  username?: string | null;
  avatar_url?: string | null;
  xp?: number | null;
  equipped_frame?: string | null;
  background?: string | null;
  discord_roles?: unknown;
  profile_island?: Island | null;
}

/** The profile banner shared by /u/<handle> and the owner's own /profile. */
export function ProfileHeader({
  profile,
  name,
  nickColor,
  texts: t,
  children,
}: {
  profile: ProfileHeaderData;
  name: string;
  nickColor: string | null;
  texts: LocaleMessages["publicProfile"];
  /** Under the name: follow button for a visitor, badges and account links for the owner. */
  children?: ReactNode;
}) {
  const island = profile.profile_island && ISLAND_THEME[profile.profile_island] ? profile.profile_island : "studio";
  const theme = ISLAND_THEME[island];
  const { level, nextLevelXp, progress } = levelFromXp(profile.xp ?? 0);
  // A bought background (shop cosmetic) wins over the island banner.
  const background = profile.background && BACKGROUND_OPTIONS.includes(profile.background) ? profile.background : null;
  const roles = Array.isArray(profile.discord_roles) ? (profile.discord_roles as string[]) : [];

  return (
    <header className="glass overflow-hidden rounded-[var(--radius-card)]">
      <div className={cn("relative h-40 overflow-hidden md:h-56", theme.bg)}>
        {background ? (
          <Image
            src={`/assets/discord/backgrounds/${encodeURIComponent(background)}.png`}
            alt=""
            fill
            sizes="(min-width: 1024px) 80vw, 100vw"
            priority
            className="object-cover"
          />
        ) : (
          <img
            src={islandArt(island)}
            alt=""
            aria-hidden="true"
            className="absolute right-4 top-3 h-[180%] w-auto md:right-12"
          />
        )}
      </div>
      <div className="flex flex-col gap-5 px-6 pb-6 md:flex-row md:items-start md:px-10">
        <div className="relative -mt-14 h-28 w-28 shrink-0 md:-mt-16 md:h-32 md:w-32">
          <AvatarFrame frameId={profile.equipped_frame ?? undefined} />
          {profile.avatar_url ? (
            <img
              src={smallAvatarUrl(profile.avatar_url, 256)}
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
        <div className="flex min-w-0 flex-1 flex-col gap-1 md:pt-4">
          {/* nickColor is a validated #hex from the shop item. */}
          <h1 className="truncate text-3xl tracking-tight md:text-5xl" style={nickColor ? { color: nickColor } : undefined}>
            {name}
          </h1>
          {profile.handle && <p className="text-sm text-muted-foreground">@{profile.handle}</p>}
          {roles.length > 0 && <DiscordRolesPanel discordRoles={roles} />}
          {children && <div className="mt-2">{children}</div>}
        </div>
        <div className="w-full md:w-64 md:self-end">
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
  );
}
