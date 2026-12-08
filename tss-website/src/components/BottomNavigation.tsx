"use client";

import Link from "@/components/locale-link";
import { usePathname } from "@/lib/locale-navigation";
import { User } from "lucide-react";
import { cn } from "../lib/utils";
import { useLanguage } from "@/hooks/use-translation";
import { MAIN_NAV, ISLAND_NAV, ISLAND_CLASSES, isActivePath, type NavItem } from "@/lib/navigation";

// Mobile tab bar, five items: Discover, the three islands and the profile.
// Hidden on lg+ with CSS (no matchMedia), so it never flashes on desktop.
// Labels come from t.bottomNav (short strings written for this bar).
const PROFILE_ITEM = { href: "/profile", icon: User } as const;

export function BottomNavigation() {
  const pathname = usePathname();
  const { t } = useLanguage();

  const items: { href: string; label: string; icon: NavItem["icon"]; island?: NavItem["island"] }[] = [
    ...[...MAIN_NAV, ...ISLAND_NAV].map((item) => ({
      href: item.href,
      label: t.bottomNav[item.labelKey as keyof typeof t.bottomNav] ?? t.nav[item.labelKey],
      icon: item.icon,
      island: item.island,
    })),
    { ...PROFILE_ITEM, label: t.bottomNav.profile },
  ];

  return (
    <nav
      className="lg:hidden fixed left-2 right-2 z-50"
      style={{ bottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}
      aria-label={t.nav.mainMenu}
    >
      <ul className="mx-auto max-w-lg flex items-stretch h-16 px-1 rounded-2xl glass">
        {items.map((item) => {
          const active = isActivePath(pathname, item.href);
          const activeClass = item.island ? ISLAND_CLASSES[item.island].active : "bg-ocean-bg text-ocean-ink";
          return (
            <li key={item.href} className="min-w-0 flex-1 p-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "h-full p-0 flex flex-col items-center justify-center gap-1 rounded-xl transition-colors",
                  active ? activeClass : "text-[var(--text-muted)] hover:text-[var(--text)]"
                )}
              >
                <item.icon size={18} strokeWidth={2.25} aria-hidden />
                <span className="w-full truncate text-center text-[0.625rem] font-semibold leading-none">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
