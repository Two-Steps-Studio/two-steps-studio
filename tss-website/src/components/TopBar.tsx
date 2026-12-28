"use client";

import { Bell, Briefcase } from "lucide-react";
import { Button } from "./ui/button";
import { useEffect, useState } from "react";
import Link from "@/components/locale-link";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-translation";
import { useAuth } from "@/hooks/use-auth";
import { usePathname } from "@/lib/locale-navigation";
import { headerLoginHref } from "@/lib/safe-next";
import { useUnreadNotifications } from "@/hooks/use-unread-notifications";
import { useIsTeamMember } from "@/hooks/use-is-team-member";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { LanguageSelect } from "./LanguageSelect";
import { SearchBox } from "./SearchBox";
import { supabase } from "@/lib/supabase";
import { loadHeaderProfile } from "@/lib/header-profile";
import { toProxiedAvatarUrl } from "@/lib/discord-avatar";
import { getProfileId } from "@/lib/profile-id";

export function TopBar({ className }: { className?: string }) {
  const { t } = useLanguage();
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const unread = useUnreadNotifications(user);
  const teamMember = useIsTeamMember(user);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string>("");
  // null = unknown: the balance is hidden rather than showing a made-up 0,00 zł.
  const [plnBalance, setPlnBalance] = useState<string | null>(null);

  // Hydrate plnBalance from localStorage on client only (after mount)
  useEffect(() => {
    try {
      const stored = localStorage.getItem("pln_balance");
      if (stored !== null) {
        setPlnBalance(
          Number(stored).toLocaleString("pl-PL", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })
        );
      }
    } catch {}
  }, []);

  useEffect(() => {
    const loadProfile = async () => {
      if (!user || !supabase) return;
      const emailName = (user.email ?? "").split("@")[0] || "";
      setDisplayName(user.user_metadata?.full_name || emailName);
      const metaAvatar = (user.user_metadata as any)?.avatar_url || (user.user_metadata as any)?.picture || null;
      if (metaAvatar) setAvatarUrl(metaAvatar);
      // profiles.id is the Discord snowflake (its Discord identity),
      // not the Supabase Auth UUID (user.id) — those are two different
      // values for any Discord-linked account. Querying by user.id matched
      // a different, empty row instead of the real profile, so the avatar
      // set through the app's own upload (which writes to profiles.avatar_url
      // keyed by the Discord id) never showed here.
      const discordId = getProfileId(user);
      const data = await loadHeaderProfile(discordId);
      // Use data if available, otherwise use fallbacks. A profile row with
      // no avatar_url (never uploaded a custom one) is still truthy, so only
      // overwrite the metadata-seeded avatar when the row actually has one --
      // otherwise this was wiping out the Discord OAuth avatar that had
      // already been set above, leaving only the initials fallback (mirrors
      // MobileHeader, which never had this bug).
      const profileData = data || { avatar_url: metaAvatar, username: null };
      if (profileData.avatar_url) setAvatarUrl(profileData.avatar_url);
      setDisplayName((profileData.username as string) || user.user_metadata?.full_name || emailName);
      // Separate query: if pln_balance is missing on a database, only the
      // balance stays hidden and the avatar/name query above still works.
      const { data: money, error: moneyError } = await supabase
          .from("profiles")
          .select("pln_balance")
          .eq("id", discordId)
          .maybeSingle();
      if (moneyError || !money) return;
      const balance = Number(money.pln_balance ?? 0);
      localStorage.setItem("pln_balance", String(balance));
      setPlnBalance(balance.toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    };
    loadProfile();
  }, [user]);

  useEffect(() => {
    const handler = (e: any) => {
      const d = e?.detail || {};
      if (d.avatar_url) setAvatarUrl(d.avatar_url);
      if (d.username) setDisplayName(d.username);
      if (d.pln_balance !== undefined) {
        localStorage.setItem("pln_balance", String(d.pln_balance));
        setPlnBalance(
          Number(d.pln_balance).toLocaleString("pl-PL", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })
        );
      }
    };
    window.addEventListener("profile:updated", handler as any);
    return () => {
      window.removeEventListener("profile:updated", handler as any);
    };
  }, []);

  const iconLink = "relative flex size-10 items-center justify-center rounded-xl transition-colors hover:bg-[var(--surface-hover)] focus-visible:outline-2 focus-visible:outline-[var(--color-ring)]";

  return (
    // One surface with the page: a line under it, no boxes inside a box.
    <header className={cn("window-bar fixed top-0 right-0 left-0 z-40 h-16 border-b border-[var(--border-color)] bg-[var(--bg)] lg:left-[240px]", className)}>
      <div className="window-bar-content mx-auto flex h-full w-full max-w-[1400px] items-center justify-between gap-6 px-4 md:px-6 lg:px-8">
        {/* TopBar only renders from lg up; phones use MobileHeader. */}
        <SearchBox />

        <div className="flex shrink-0 items-center gap-2">
          <LanguageSelect />

          {teamMember && (
            <Link href="/team" aria-label={t.nav.team} className={iconLink}>
              <Briefcase size={20} aria-hidden />
            </Link>
          )}

          {user && (
            <Link href="/notifications" aria-label={t.nav.notifications} className={iconLink}>
              <Bell size={20} aria-hidden />
              {unread > 0 && (
                <span className="absolute right-0 top-0 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-[var(--color-general)] px-1 text-[0.625rem] font-bold text-on-accent">
                  {unread}
                </span>
              )}
            </Link>
          )}

          {/* Guests have no balance. */}
          {user && plnBalance !== null && (
            <span className="ml-2 whitespace-nowrap text-sm font-semibold tabular-nums">
              <span className="sr-only">{t.nav.balance}: </span>
              {plnBalance} zł
            </span>
          )}

          {!loading && user ? (
            <Link
              href="/profile"
              aria-label={t.nav.profile}
              className="ml-2 flex items-center gap-2.5 rounded-xl py-1 pl-3 pr-1 transition-colors hover:bg-[var(--surface-hover)] focus-visible:outline-2 focus-visible:outline-[var(--color-ring)]"
            >
              <span className="max-w-[160px] truncate text-sm font-semibold">{displayName || t.nav.userFallback}</span>
              <Avatar className="size-9">
                {avatarUrl ? (
                  <AvatarImage src={toProxiedAvatarUrl(avatarUrl)} alt="" onError={() => setAvatarUrl(null)} />
                ) : (
                  <AvatarFallback className="font-bold">{(displayName?.[0] || "U").toUpperCase()}</AvatarFallback>
                )}
              </Avatar>
            </Link>
          ) : (
            <Button asChild className="ml-2 h-10 bg-[var(--text)] px-5 text-[var(--bg)] shadow-none hover:bg-[var(--text)]/85">
              <Link href={headerLoginHref(pathname)}>{t.nav.login}</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
