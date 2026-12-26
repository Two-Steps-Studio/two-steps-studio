"use client";

import { useState } from "react";
import Link from "@/components/locale-link";
import { usePathname } from "@/lib/locale-navigation";
import { Map as MapIcon, User } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "../lib/utils";
import { useLanguage } from "@/hooks/use-translation";
import { MAIN_NAV, ISLAND_NAV, SECONDARY_NAV, ISLAND_CLASSES, ISLAND_SECTIONS, isActivePath, type NavItem } from "@/lib/navigation";

// Mobile tab bar, five items: Discover, Islands (a list of the island
// sub-sites, which no longer fit one per tab), Community, Journal and the
// profile (agreed with the owner 2026-12-08, may still change).
// Hidden on lg+ with CSS (no matchMedia), so it never flashes on desktop.
// Labels come from t.bottomNav (short strings written for this bar).
const PROFILE_ITEM = { href: "/profile", icon: User } as const;

export function BottomNavigation() {
  const pathname = usePathname();
  const { t } = useLanguage();
  const [islandsOpen, setIslandsOpen] = useState(false);

  const label = (item: NavItem) =>
    t.bottomNav[item.labelKey as keyof typeof t.bottomNav] ?? t.nav[item.labelKey];
  const tab = (active: boolean, activeClass = "bg-ocean-bg text-ocean-ink") =>
    cn(
      "h-full w-full p-0 flex flex-col items-center justify-center gap-1 rounded-xl transition-colors",
      active ? activeClass : "text-[var(--text-muted)] hover:text-[var(--text)]"
    );
  const tabLabel = "w-full truncate text-center text-[0.625rem] font-semibold leading-none";
  const activeIsland = ISLAND_NAV.find((item) => isActivePath(pathname, item.href));

  const links = (items: { href: string; label: string; icon: NavItem["icon"] }[]) =>
    items.map((item) => {
      const active = isActivePath(pathname, item.href);
      return (
        <li key={item.href} className="min-w-0 flex-1 p-1">
          <Link href={item.href} aria-current={active ? "page" : undefined} className={tab(active)}>
            <item.icon size={18} strokeWidth={2.25} aria-hidden />
            <span className={tabLabel}>{item.label}</span>
          </Link>
        </li>
      );
    });

  return (
    <nav
      className="lg:hidden fixed left-2 right-2 z-50"
      style={{ bottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}
      aria-label={t.nav.mainMenu}
    >
      <ul className="mx-auto max-w-lg flex items-stretch h-16 px-1 rounded-2xl glass">
        {links(MAIN_NAV.map((item) => ({ ...item, label: label(item) })))}
        <li className="min-w-0 flex-1 p-1">
          <Popover open={islandsOpen} onOpenChange={setIslandsOpen}>
            <PopoverTrigger
              className={tab(!!activeIsland, activeIsland?.island ? ISLAND_CLASSES[activeIsland.island].active : undefined)}
            >
              <MapIcon size={18} strokeWidth={2.25} aria-hidden />
              <span className={tabLabel}>{t.bottomNav.islands}</span>
            </PopoverTrigger>
            <PopoverContent side="top" sideOffset={12} collisionPadding={8} className="max-h-[var(--radix-popover-content-available-height)] w-72 max-w-[calc(100vw-1rem)] overflow-y-auto bg-[var(--card-bg)] p-2 supports-[backdrop-filter]:bg-[var(--card-bg)]">
              <ul className="flex flex-col gap-1">
                {ISLAND_NAV.map((item) => {
                  const active = isActivePath(pathname, item.href);
                  const colors = item.island ? ISLAND_CLASSES[item.island] : null;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        onClick={() => setIslandsOpen(false)}
                        className={cn(
                          "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold",
                          active && colors ? colors.active : "hover:bg-[var(--surface-hover)]"
                        )}
                      >
                        <item.icon size={18} aria-hidden />
                        <span className="flex-1">{t.nav[item.labelKey]}</span>
                        {colors && <span aria-hidden className={cn("size-2 rounded-full", colors.dot)} />}
                      </Link>
                      {item.island && ISLAND_SECTIONS[item.island].length > 0 && (
                        <ul className="ml-5 mb-1 grid grid-cols-2 gap-x-1 border-l-2 border-[var(--border-color)] pl-2">
                          {ISLAND_SECTIONS[item.island].map((section) => {
                            const current = isActivePath(pathname, section.href);
                            return (
                              <li key={section.href} className="min-w-0">
                                <Link
                                  href={section.href}
                                  aria-current={current ? "page" : undefined}
                                  onClick={() => setIslandsOpen(false)}
                                  className={cn(
                                    "flex min-h-11 items-center rounded-lg px-3 text-sm font-medium",
                                    current && colors ? colors.active : "text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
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
                })}
              </ul>
            </PopoverContent>
          </Popover>
        </li>
        {links([
          // Collaborate stays in the desktop sidebar only: five tabs is the limit.
          ...SECONDARY_NAV.filter((item) => item.labelKey !== "collaborate").map((item) => ({ ...item, label: label(item) })),
          { ...PROFILE_ITEM, label: t.bottomNav.profile },
        ])}
      </ul>
    </nav>
  );
}
