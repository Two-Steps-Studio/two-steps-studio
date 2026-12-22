"use client";

import { useTheme } from "next-themes";
import { Moon, Sun, Bell, Briefcase, LogIn, Search } from "lucide-react";
import { Button } from "./ui/button";
import { useEffect, useState } from "react";
import { useSectionTheme } from "@/hooks/use-section-theme";
import { useLanguage } from "@/hooks/use-translation";
import Link from "@/components/locale-link";
import Image from "next/image";
import { useAuth } from "@/hooks/use-auth";
import { useUnreadNotifications } from "@/hooks/use-unread-notifications";
import { useIsTeamMember } from "@/hooks/use-is-team-member";
import { supabase } from "@/lib/supabase";
import { toProxiedAvatarUrl } from "@/lib/discord-avatar";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { m, AnimatePresence } from "framer-motion";
import { useMounted } from "@/hooks/use-mounted";

export function MobileHeader() {
  const { setTheme, resolvedTheme } = useTheme();
  // next-themes can't know the real theme during SSR (it lives in
  // localStorage), so resolvedTheme differs between the server-rendered
  // markup and the client's first paint. Gate the icon on mount - same
  // pattern Sidebar.tsx uses for its own theme toggle - instead of
  // rendering it from a value that disagrees with the server.
  const mounted = useMounted();
  // Same source the sidebar uses, so both swap to the section's own logo
  // (Games / Records / DEV / E-Sport / main) as the user moves around.
  const { logo, color: sectionColor } = useSectionTheme();
  const { t } = useLanguage();
  const { user, loading } = useAuth();
  const unread = useUnreadNotifications(user);
  const teamMember = useIsTeamMember(user);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string>("");

  useEffect(() => {
    if (!user) return;

    const loadProfile = async () => {
      if (!supabase) return;
      const emailName = (user.email ?? "").split("@")[0] || "";
      setDisplayName(user.user_metadata?.full_name || emailName);
      // Auth metadata only ever holds an OAuth-provided picture. The app's
      // own avatar upload (api/avatars/upload) writes solely to the
      // `profiles` row, never to metadata — so metadata-only was blank for
      // anyone who set an avatar through the app itself. Seed from metadata
      // for an instant paint, then overwrite with the real row once it loads
      // (mirrors TopBar, which already does this).
      const metaAvatar = (user.user_metadata as any)?.avatar_url || (user.user_metadata as any)?.picture || null;
      if (metaAvatar) setAvatarUrl(metaAvatar);

      // profiles.id is the Discord snowflake (user_metadata.provider_id),
      // not the Supabase Auth UUID (user.id) — querying by user.id matched
      // a different, empty row instead of the real profile.
      const discordId = (user.user_metadata as any)?.provider_id || user.id;
      const { data } = await supabase
        .from("profiles")
        .select("avatar_url,username")
        .eq("id", discordId)
        .maybeSingle();
      if (data?.avatar_url) setAvatarUrl(data.avatar_url);
      if (data?.username) setDisplayName(data.username);
    };
    loadProfile();
  }, [user]);

  useEffect(() => {
    // Local binding: the cleanup closure below needs the non-null client too.
    const client = supabase;
    if (!user || !client) return;
    const discordId = (user.user_metadata as any)?.provider_id || user.id;

    // Unique-per-mount topic: supabase.channel(topic) dedupes by topic
    // string across the whole app, and supabase.removeChannel() is async
    // (it awaits a real unsubscribe round-trip before deregistering the
    // topic) — so a fixed topic risks a remount reusing a still-registered
    // channel from the previous mount and throwing on .on() after
    // .subscribe(). See src/app/profile/page.tsx for the same fix with the
    // full explanation.
    const channel = client
      .channel(`profile_changes:${discordId}:${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "profiles", filter: `id=eq.${discordId}` },
        (payload: any) => {
          const row = payload.new || payload.old || {};
          if (row.avatar_url) setAvatarUrl(row.avatar_url);
          if (row.username) setDisplayName(row.username);
        }
      )
      .subscribe();
    return () => {
      client.removeChannel(channel);
    };
  }, [user]);

  return (
    <header className="lg:hidden fixed top-0 left-0 right-0 z-40 glass border-b border-[var(--border-color)]">
      <div className="h-16 flex items-center justify-between gap-2 px-3 min-[360px]:px-4">
        {/* Lewa strona: Logo */}
        <div className="flex items-center gap-3">
          <Link
            href="/"
            aria-label={t.nav.homeAriaLabel}
            style={{ "--section-color": sectionColor } as React.CSSProperties}
            className="group relative flex items-center gap-2 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--section-color)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]"
          >
            <Image
              key={logo}
              src={logo}
              alt="Two Steps Studio"
              width={64}
              height={64}
              priority
              className="w-12 h-12 min-[400px]:w-16 min-[400px]:h-16 shrink-0 object-contain transition-opacity duration-300"
            />
          </Link>
        </div>

        {/* Prawa strona: Akcje */}
        <div className="flex shrink-0 items-center gap-1 min-[360px]:gap-2">
          {/* Tryb + powiadomienia trzymane razem, ciaśniej niż reszta */}
          <div className="flex items-center gap-0.5">
            {/* The top bar's search box is desktop-only; on a phone the search page has its own field. */}
            <Button asChild variant="ghost" size="icon" className="rounded-xl w-9 h-10 min-[360px]:w-10 bg-black/5 dark:bg-white/5">
              <Link href="/search" aria-label={t.nav.searchPlaceholder}>
                <Search size={20} />
              </Link>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t.nav.darkMode}
              // Team members have one more icon, which leaves no room for this
              // one on 320 px phones; the theme is in Settings too.
              className={(teamMember ? "max-[359px]:hidden " : "") + "rounded-xl w-9 h-10 min-[360px]:w-10 bg-black/5 dark:bg-white/5"}
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            >
              <AnimatePresence mode="wait">
                <m.div
                  key={mounted ? resolvedTheme : "placeholder"}
                  initial={{ opacity: 0, rotate: -90 }}
                  animate={{ opacity: 1, rotate: 0 }}
                  exit={{ opacity: 0, rotate: 90 }}
                  transition={{ duration: 0.2 }}
                >
                  {mounted ? (resolvedTheme === "dark" ? <Sun size={20} /> : <Moon size={20} />) : <Moon size={20} className="opacity-0" />}
                </m.div>
              </AnimatePresence>
            </Button>

            {teamMember && (
              <Button asChild variant="ghost" size="icon" className="rounded-xl w-9 h-10 min-[360px]:w-10 bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 transition-colors relative">
                <Link href="/team" aria-label={t.nav.team}>
                  <Briefcase size={20} className="text-[var(--text)]" />
                </Link>
              </Button>
            )}

            {user && (
              <Button asChild variant="ghost" size="icon" className="rounded-xl w-9 h-10 min-[360px]:w-10 bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 transition-colors relative">
                <Link href="/notifications" aria-label={t.nav.notifications}>
                  <Bell size={20} className="text-[var(--text)]" />
                  {unread > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-0.5 rounded-full bg-[var(--color-general)] text-on-accent text-[0.5625rem] font-black flex items-center justify-center border border-[var(--border-color)]">
                      {unread}
                    </span>
                  )}
                </Link>
              </Button>
            )}
          </div>

          {!loading && user ? (
            <Button asChild variant="ghost" className="rounded-xl h-10 px-1.5 gap-1.5 hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
              <Link href="/profile" aria-label={t.nav.profile}>
                {displayName && (
                  // Only where it fits next to the logo and up to four icon buttons.
                  <span className="hidden min-[440px]:inline text-xs font-bold text-[var(--text)] max-w-[84px] truncate">{displayName}</span>
                )}
                <Avatar className="w-8 h-8 border border-[var(--border-color)]">
                  {avatarUrl ? (
                    <AvatarImage src={toProxiedAvatarUrl(avatarUrl)} alt="Avatar" />
                  ) : (
                    <AvatarFallback className="text-xs">{displayName?.[0]?.toUpperCase()}</AvatarFallback>
                  )}
                </Avatar>
              </Link>
            </Button>
          ) : !loading ? (
            <Button asChild variant="ghost" className="rounded-xl h-10 px-3 gap-1.5 bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 transition-colors">
              <Link href="/login">
                <LogIn size={18} className="text-[var(--text)]" />
                <span className="text-sm font-bold text-[var(--text)]">{t.nav.login}</span>
              </Link>
            </Button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
