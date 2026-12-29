"use client";

import { useEffect, useRef, useState } from "react";
import Link from "@/components/locale-link";
import { usePathname } from "@/lib/locale-navigation";
import { ADMIN_PANELS, type AdminBadges } from "@/lib/admin-panels";
import { ADMIN_ICONS } from "./admin-icons";
import { cn } from "@/lib/utils";

// Side menu on wide screens, grouped, with how much waits in each queue; a
// scrollable row of chips on phones. A team lead sees only their panels.
export default function AdminNav({ leadOnly = false }: { leadOnly?: boolean }) {
  const pathname = usePathname();
  const activeRef = useRef<HTMLAnchorElement>(null);
  const [badges, setBadges] = useState<AdminBadges | null>(null);
  // On phones the menu is a scrolling row: bring the current panel into view.
  useEffect(() => {
    // Only the row itself: scrollIntoView also moved the whole page on wide
    // screens, past the panel's title.
    const link = activeRef.current;
    const row = link?.closest("ul");
    if (link && row) row.scrollLeft = link.offsetLeft - (row.clientWidth - link.offsetWidth) / 2;
  }, [pathname]);
  // Once per visit of the panel (the layout, and this menu, stay mounted).
  useEffect(() => {
    if (leadOnly) return;
    fetch("/api/admin/badges")
      .then((res) => (res.ok ? res.json() : null))
      .then(setBadges)
      .catch(() => {});
  }, [leadOnly]);
  const isActive = (href: string) =>
    href === "/admin"
      ? pathname === "/admin"
      : pathname === href || pathname.startsWith(`${href}/`);

  const panels = ADMIN_PANELS.filter((p) => !leadOnly || p.lead);
  return (
    <nav aria-label="Panel admina" className="min-w-0 lg:sticky lg:top-24 lg:self-start">
      <ul className="relative flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0">
        {panels.map(({ href, icon, title, group, badge }, i) => {
          const Icon = ADMIN_ICONS[icon];
          const active = isActive(href);
          const count = badge && badges ? badges[badge] : 0;
          const firstOfGroup = i > 0 && panels[i - 1].group !== group;
          return (
            <li key={href} className={cn("shrink-0", firstOfGroup && "lg:mt-3")}>
              {(i === 0 || firstOfGroup) && !leadOnly && (
                <p className="hidden px-3 pb-1 text-xs text-[var(--text-muted)] lg:block" aria-hidden>
                  {group}
                </p>
              )}
              <Link
                href={href}
                ref={active ? activeRef : undefined}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-2xl border px-3 py-2 text-sm transition-colors",
                  active
                    ? "border-[var(--text)] bg-[var(--card-bg)] font-semibold text-[var(--text)]"
                    : "border-transparent text-[var(--text-muted)] hover:bg-[var(--card-bg)] hover:text-[var(--text)]",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {title}
                {count > 0 && (
                  <span className="ml-auto rounded-full bg-[var(--color-general)] px-1.5 text-xs font-semibold tabular-nums text-on-accent">
                    {count}<span className="sr-only"> czeka</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
