"use client";

import Link from "@/components/locale-link";
import Image from "next/image";
import { X, Sun, Moon, Settings, LayoutDashboard } from "lucide-react";
import { usePathname } from "@/lib/locale-navigation";
import { cn } from "../lib/utils";
import { useSidebar } from "@/hooks/use-sidebar";
import { useEffect, useState } from "react";
import { useSectionTheme } from "../hooks/use-section-theme";
import { useLanguage } from "../hooks/use-translation";
import { useTheme } from "next-themes";
import { SidebarStats } from "./SidebarStats";
import { supabase } from "@/lib/supabase";
import { useMounted } from "@/hooks/use-mounted";
import { getProfileId } from "@/lib/profile-id";
import { useAuth } from "@/hooks/use-auth";
import { useIsAdmin } from "@/hooks/use-is-admin";
import { MAIN_NAV, ISLAND_NAV, SECONDARY_NAV, ISLAND_CLASSES, ISLAND_SECTIONS, isActivePath, type NavItem } from "@/lib/navigation";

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

  const [stats, setStats] = useState({
    total_members: 0,
    online_users: 0,
    total_voice_minutes: 0
  });

  // Pobierz dane od razu, potem co 60 sekund
  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await fetch("/api/stats");
        const data = await res.json();
        setStats({
          total_members: data.member_count || data.online_users || 0,
          online_users: data.online_users || 0,
          total_voice_minutes: data.total_voice_minutes || 0,
        });
      } catch (error) {
        // Transient network hiccup on a background 60s poll - not worth
        // surfacing as a hard error (Next's dev overlay treats console.error
        // as a reportable error even though this is already handled).
        console.warn('[Sidebar] Fetch stats failed:', error);
      }
    };

    fetchStats(); // Immediate fetch
    // Then every 60s, skipped in background tabs where nobody sees the numbers.
    const interval = setInterval(() => { if (!document.hidden) fetchStats(); }, 60000);

    return () => clearInterval(interval);
  }, []);

  const isVisible = (item: NavItem) => !item.island || categoryVisibility[item.island];

  const renderItem = (item: NavItem) => {
    const active = isActivePath(pathname, item.href);
    const island = item.island ? ISLAND_CLASSES[item.island] : null;
    const sections = item.island ? ISLAND_SECTIONS[item.island] : [];
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          onClick={close}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold transition-colors",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-ring)]",
            active
              ? island?.active ?? "bg-ocean-bg text-ocean-ink"
              : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)]"
          )}
        >
          <item.icon className="w-4 h-4 shrink-0" strokeWidth={2.25} aria-hidden />
          <span className="truncate">{t.nav[item.labelKey]}</span>
          {island && <span className={cn("ml-auto w-2 h-2 rounded-full", island.dot)} aria-hidden />}
        </Link>
        {/* Two columns: always in view without pushing Community and the Journal off the screen. */}
        {sections.length > 0 && (
          <ul className="ml-[1.1875rem] mb-1 grid grid-cols-2 gap-x-1 border-l-2 border-[var(--border-color)] pl-2">
            {sections.map((section) => {
              const current = isActivePath(pathname, section.href);
              return (
                <li key={section.href} className="min-w-0">
                  <Link
                    href={section.href}
                    onClick={close}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "block truncate rounded-lg px-2 py-1 text-[0.8125rem] font-medium transition-colors",
                      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-ring)]",
                      current
                        ? cn("font-semibold", island?.active)
                        : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)]"
                    )}
                  >
                    {section.label(t)}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </li>
    );
  };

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

      {/* The menu comes before the numbers, so every link fits on a normal screen; the thin scrollbar shows when it doesn't. */}
      <div className="flex-1 min-h-0 overflow-y-auto [scrollbar-width:thin]">
        <nav className="px-3 pb-3" aria-label={t.nav.mainMenu}>
          <ul className="space-y-0.5">{MAIN_NAV.map(renderItem)}</ul>

          <h2 className="mt-3 mb-1 px-3 text-xs font-semibold text-[var(--text-muted)]">
            {t.nav.islands}
          </h2>
          <ul className="space-y-0.5">{ISLAND_NAV.filter(isVisible).map(renderItem)}</ul>

          <ul className="mt-3 space-y-0.5">{SECONDARY_NAV.map(renderItem)}</ul>
        </nav>
        <SidebarStats translations={t} stats={stats} />
      </div>

      <div className="px-3 pt-3 border-t border-[var(--border-color)] space-y-1">
        {isAdmin && (
          <Link
            href="/admin"
            onClick={close}
            aria-current={isActivePath(pathname, "/admin") ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold transition-colors",
              isActivePath(pathname, "/admin")
                ? "bg-ocean-bg text-ocean-ink"
                : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)]"
            )}
          >
            <LayoutDashboard size={16} aria-hidden />
            <span>{t.nav.adminPanel}</span>
          </Link>
        )}
        <div className="flex items-center gap-1">
          <Link
            href="/settings"
            onClick={close}
            aria-current={pathname === "/settings" ? "page" : undefined}
            className={cn(
              "flex flex-1 items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold transition-colors",
              pathname === "/settings"
                ? "bg-ocean-bg text-ocean-ink"
                : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)]"
            )}
          >
            <Settings size={16} aria-hidden />
            <span>{t.nav.settings}</span>
          </Link>
          {mounted && (
            <button
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              aria-label={t.nav.darkMode}
              aria-pressed={resolvedTheme === "dark"}
              className="flex size-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors"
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