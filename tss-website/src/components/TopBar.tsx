"use client";

import { useTheme } from "next-themes";
import { Moon, Sun, User as UserIcon, Bell, Briefcase, LogIn, Languages, Upload } from "lucide-react";
import { Button } from "./ui/button";
import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "@/components/locale-link";
import { m, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-translation";
import { useAuth } from "@/hooks/use-auth";
import { useUnreadNotifications } from "@/hooks/use-unread-notifications";
import { useIsTeamMember } from "@/hooks/use-is-team-member";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { LanguageSelect } from "./LanguageSelect";
import { SearchBox } from "./SearchBox";
import { supabase } from "@/lib/supabase";
import { toProxiedAvatarUrl } from "@/lib/discord-avatar";
import { useMounted } from "@/hooks/use-mounted";

const noopSubscribe = () => () => {};

function readCachedPlnBalance(): string | null {
  try {
    return localStorage.getItem("pln_balance");
  } catch {
    return null;
  }
}

export function TopBar({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const { t, language, setLanguage } = useLanguage();
  const { user, loading } = useAuth();
  const unread = useUnreadNotifications(user);
  const teamMember = useIsTeamMember(user);
  const mounted = useMounted();
  const [isScrolled, setIsScrolled] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string>("");
  // Balance from this session's query/events, else the one cached in
  // localStorage by an earlier visit (read on the client only - the server
  // and hydration see null). null = unknown: the balance is hidden rather
  // than showing a made-up 0,00 zł.
  const [livePlnBalance, setPlnBalance] = useState<number | null>(null);
  const cachedPlnBalance = useSyncExternalStore(noopSubscribe, readCachedPlnBalance, () => null);
  const plnBalanceValue = livePlnBalance ?? (cachedPlnBalance !== null ? Number(cachedPlnBalance) : null);
  const plnBalance =
    plnBalanceValue === null
      ? null
      : plnBalanceValue.toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);


  useEffect(() => {
    const loadProfile = async () => {
      if (!user || !supabase) return;
      const emailName = (user.email ?? "").split("@")[0] || "";
      setDisplayName(user.user_metadata?.full_name || emailName);
      const metaAvatar = (user.user_metadata as any)?.avatar_url || (user.user_metadata as any)?.picture || null;
      if (metaAvatar) setAvatarUrl(metaAvatar);
      // profiles.id is the Discord snowflake (user_metadata.provider_id),
      // not the Supabase Auth UUID (user.id) — those are two different
      // values for any Discord-linked account. Querying by user.id matched
      // a different, empty row instead of the real profile, so the avatar
      // set through the app's own upload (which writes to profiles.avatar_url
      // keyed by the Discord id) never showed here.
      const discordId = (user.user_metadata as any)?.provider_id || user.id;
      // NOTE: `pln_balance` was previously selected here but that column
      // does not exist on the live `profiles` table (CLAUDE.md documents a
      // migration adding it that was never actually applied) -- selecting a
      // nonexistent column fails the *entire* query, so this never once
      // reached the real row and always fell through to metadata-only,
      // which is why the profile's real (custom-uploaded) avatar never
      // showed here even though MobileHeader's equivalent, narrower query
      // (no pln_balance) worked fine.
      const { data } = await supabase
          .from("profiles")
          .select("avatar_url,username")
          .eq("id", discordId)
          .maybeSingle();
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
      setPlnBalance(balance);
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
        setPlnBalance(Number(d.pln_balance));
      }
    };
    window.addEventListener("profile:updated", handler as any);
    return () => {
      window.removeEventListener("profile:updated", handler as any);
    };
  }, []);

  // Realtime subscription removed - profile data is synced via regular queries
  // See: https://supabase.com/docs/guides/realtime#react-client
  // The profile is already loaded on mount and refetched when user changes

  return (
      <header className={cn(
          "fixed top-0 right-0 left-0 lg:left-[240px] z-[40] transition-all duration-500 px-4 pt-4",
          isScrolled ? "h-[70px]" : "h-[80px]",
          className
      )}>
        <div className={cn(
            "h-full w-full glass rounded-2xl px-4 md:px-6 flex items-center justify-between transition-all duration-500",
            isScrolled ? "shadow-2xl shadow-black/10 translate-y-[-4px]" : ""
        )}>
          {/* Left side: search (TopBar only renders from lg up; phones use MobileHeader) */}
          <div className="flex items-center gap-4 flex-1">
            <SearchBox />
          </div>

          {/* Right Side: Actions */}
          <div className="flex items-center gap-2 md:gap-4">
            <div className="flex items-center gap-1.5">
              {mounted && (
                  <LanguageSelect />
              )}

              {teamMember && (
                <Button asChild variant="ghost" size="icon" className="rounded-2xl w-11 h-11 relative bg-[var(--bg)] border border-[var(--border-color)] transition-all hover:scale-105 active:scale-95 cursor-pointer">
                  <Link href="/team" aria-label={t.nav.team}>
                    <Briefcase size={20} className="text-[var(--text)]" />
                  </Link>
                </Button>
              )}

              {user && (
                <Button asChild variant="ghost" size="icon" className="rounded-2xl w-11 h-11 relative bg-[var(--bg)] border border-[var(--border-color)] transition-all hover:scale-105 active:scale-95 cursor-pointer">
                  <Link href="/notifications" aria-label={t.nav.notifications}>
                    <Bell size={20} />
                    {unread > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-[var(--color-general)] text-on-accent text-[0.625rem] font-black flex items-center justify-center border-2 border-[var(--bg)]">
                        {unread}
                      </span>
                    )}
                  </Link>
                </Button>
              )}
            </div>

            <div className="w-px h-8 bg-[var(--border-color)] mx-1" />
            
                  {/* Balans PLN - tylko dla zalogowanych, gość nie ma salda */}
                  {user && plnBalance !== null && (
                    <>
                      <div className="hidden md:flex flex-col items-end mr-2">
                        <span className="text-xs text-muted-foreground font-medium">{t.nav.balance}</span>
                        <span className="text-sm font-black tabular-nums text-ocean-ink">
                          {plnBalance} zł
                        </span>
                      </div>
                      <div className="w-px h-8 bg-[var(--border-color)] mx-1" />
                    </>
                  )}
            
                  {!loading && user ? (
                      <div className="flex items-center gap-1">
                        {/* Nazwa użytkownika */}
                        <div className="hidden sm:flex flex-col items-end mr-1">
                          <span className="text-xs text-muted-foreground font-medium text-[var(--text)]">{t.nav.greeting}</span>
                          <span className="text-sm font-black text-ocean-ink truncate max-w-[160px]">
                            {displayName || t.nav.userFallback}
                          </span>
                        </div>

                  <Link href="/profile" aria-label={t.nav.profile}>
                    <m.div
                        whileHover={{ scale: 1.05, borderColor: "var(--color-general)" }}
                        whileTap={{ scale: 0.95 }}
                        className="w-11 h-11 rounded-full border-2 border-[var(--border-color)] overflow-hidden flex items-center justify-center bg-black/5 dark:bg-white/5 cursor-pointer transition-all relative group"
                    >
                      <Avatar className="w-11 h-11">
                        {avatarUrl ? (
                            <AvatarImage src={toProxiedAvatarUrl(avatarUrl)} alt="Avatar" onError={() => setAvatarUrl(null)} />
                        ) : (
                            <AvatarFallback className=" font-bold">
                              {(displayName?.[0] || "U").toUpperCase()}
                            </AvatarFallback>
                        )}
                      </Avatar>
                      <div className="absolute inset-0 bg-[var(--color-general)] opacity-0 group-hover:opacity-10 transition-opacity" />
                    </m.div>
                  </Link>
                </div>
            ) : (
                <Button asChild variant="outline" className="rounded-2xl h-11 px-4 border-[var(--border-color)] hover:bg-white/5 font-bold flex items-center gap-2">
                  <Link href="/login">
                    <LogIn size={18} />
                    <span className="hidden sm:inline">{t.nav.login}</span>
                  </Link>
                </Button>
            )}
          </div>
        </div>
      </header>
  );
}