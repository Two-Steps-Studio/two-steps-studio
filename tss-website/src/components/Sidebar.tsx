"use client";

import Link from "@/components/locale-link";
import Image from "next/image";
import { X, Sun, Moon, Settings, LayoutDashboard } from "lucide-react";
import { usePathname } from "@/lib/locale-navigation";
import { useSidebar } from "@/hooks/use-sidebar";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { useSectionTheme } from "../hooks/use-section-theme";
import { useLanguage } from "../hooks/use-translation";
import { useTheme } from "next-themes";
import { SidebarItem, sidebarRow } from "./SidebarItem";
import { SidebarStats } from "./SidebarStats";
import { supabase } from "@/lib/supabase";
import { useMounted } from "@/hooks/use-mounted";
import { getProfileId } from "@/lib/profile-id";
import { useAuth } from "@/hooks/use-auth";
import { useIsAdmin } from "@/hooks/use-is-admin";
import { MAIN_NAV, ISLAND_NAV, SECONDARY_NAV, isActivePath, type NavItem } from "@/lib/navigation";

export function Sidebar({ isOpen: sidebarOpen }: { isOpen?: boolean }) {
  const pathname = usePathname();
  const { close } = useSidebar();
  const { t } = useLanguage();
  const { logo } = useSectionTheme();
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useMounted();
  const { user } = useAuth();
  const isAdmin = useIsAdmin(user);
  // Studio and Films have no "hide this section" setting, so they are always shown.
  const [categoryVisibility, setCategoryVisibility] = useState<Record<NavItem["island"] & string, boolean>>({
    studio: true,
    games: true,
    records: true,
    films: true,
    dev: true,
  });

  useEffect(() => {
    
    // Load category visibility from profile
    // The user comes from AuthProvider: a getUser() here held the auth lock
    // for a network round trip on every page and raced AuthProvider's own
    // getSession(), which surfaced as "Lock ... was released because another
    // request stole it" when Supabase answered slowly.
    const loadCategoryVisibility = async () => {
      if (!supabase) return;
      try {
        if (user) {
          const discordId = getProfileId(user);
          const { data: profile } = await supabase
            .from("profiles")
            .select("games_visible, records_visible, dev_visible")
            .eq("id", discordId)
            .single();

          if (profile) {
            setCategoryVisibility({
              studio: true,
              films: true,
              games: profile.games_visible ?? true,
              records: profile.records_visible ?? true,
              dev: profile.dev_visible ?? true,
            });
          }
        }
      } catch (error) {
        console.error("Failed to load category visibility:", error);
      }
    };
    
    loadCategoryVisibility();

    // Listen for settings updates
    const handleSettingsUpdate = () => {
      loadCategoryVisibility();
    };

    window.addEventListener('settings-updated', handleSettingsUpdate);

    return () => {
      window.removeEventListener('settings-updated', handleSettingsUpdate);
    };
  }, [user]);

  const [stats, setStats] = useState<ComponentProps<typeof SidebarStats>["stats"]>(null);

  // Pobierz dane od razu, potem co 60 sekund
  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await fetch("/api/stats");
        const data = await res.json();
        // The server answers with zeros when it has no numbers: keep the last ones.
        if (!data.total_members) throw new Error(`no numbers (${res.status})`);
        setStats({
          total_members: data.total_members,
          online_users: data.online_users || 0,
          total_voice_minutes: data.total_voice_minutes || 0,
        });
      } catch (error) {
        // Transient network hiccup on a background 60s poll - not worth
        // surfacing as a hard error (Next's dev overlay treats console.error
        // as a reportable error even though this is already handled).
        console.warn('[Sidebar] Fetch stats failed:', error);
        setStats((now) => now ?? { total_members: 0, online_users: 0, total_voice_minutes: 0 });
      }
    };

    fetchStats(); // Immediate fetch
    // Then every 60s, skipped in background tabs where nobody sees the numbers.
    const interval = setInterval(() => { if (!document.hidden) fetchStats(); }, 60000);

    return () => clearInterval(interval);
  }, []);

  const isVisible = (item: NavItem) => !item.island || categoryVisibility[item.island];

  // The one island whose pages are open beside the menu.
  const [openIsland, setOpenIsland] = useState<string | null>(null);
  const openTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(openTimer.current), []);

  const renderItem = (item: NavItem) => (
    <SidebarItem
      key={item.href}
      item={item}
      pathname={pathname}
      open={openIsland === item.href}
      onOpen={(open, delay = 0) => {
        clearTimeout(openTimer.current);
        const apply = () => setOpenIsland((now) => (open ? item.href : now === item.href ? null : now));
        if (delay) openTimer.current = setTimeout(apply, delay);
        else apply();
      }}
      onNavigate={close}
    />
  );
  const adminRow = sidebarRow(isActivePath(pathname, "/admin"));
  const settingsRow = sidebarRow(pathname === "/settings");

  const SidebarContent = (
    <div className="flex flex-col h-full py-3 bg-[var(--sidebar-bg)] border-r border-[var(--border-color)]">
      <div className="window-drag px-5 mb-3 flex items-center justify-center relative">
        <Link href="/" onClick={close} className="block w-full h-14" aria-label={t.nav.homeAriaLabel}>
          {mounted && (
            <Image
              src={logo}
              alt="Two Steps Studio"
              width={240}
              height={140}
              className="object-contain w-auto h-full max-h-14 mx-auto scale-[1.4]"
            />
          )}
        </Link>
        <button
          onClick={close}
          aria-label={t.nav.closeMenuAriaLabel}
          className="lg:hidden absolute right-3 p-2 rounded-xl hover:bg-[var(--surface-hover)] transition-colors"
        >
          <X size={20} className="text-[var(--text)]" />
        </button>
      </div>

      <SidebarStats translations={t} stats={stats} />

      <nav className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 [scrollbar-width:thin]" aria-label={t.nav.mainMenu}>
        <ul className="space-y-1">{MAIN_NAV.map(renderItem)}</ul>
        <ul aria-label={t.nav.islands} className="my-3 space-y-1 border-y border-[var(--border-color)] py-3">
          {ISLAND_NAV.filter(isVisible).map(renderItem)}
        </ul>
        <ul className="space-y-1">{SECONDARY_NAV.map(renderItem)}</ul>
      </nav>

      <div className="space-y-1 border-t border-[var(--border-color)] px-3 pt-3">
        {isAdmin && (
          <Link href="/admin" onClick={close} aria-current={isActivePath(pathname, "/admin") ? "page" : undefined} className={adminRow.row}>
            <span className={adminRow.tile}><LayoutDashboard size={16} aria-hidden /></span>
            <span className="truncate">{t.nav.adminPanel}</span>
          </Link>
        )}
        <div className="flex items-center gap-1">
          <Link href="/settings" onClick={close} aria-current={pathname === "/settings" ? "page" : undefined} className={settingsRow.row}>
            <span className={settingsRow.tile}><Settings size={16} aria-hidden /></span>
            <span className="truncate">{t.nav.settings}</span>
          </Link>
          {mounted && (
            <button
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              aria-label={t.nav.darkMode}
              aria-pressed={resolvedTheme === "dark"}
              className="flex size-10 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
            >
              {resolvedTheme === "dark" ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  if (!sidebarOpen) return null;
  return SidebarContent;
}
