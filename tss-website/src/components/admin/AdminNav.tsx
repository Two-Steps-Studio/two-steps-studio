"use client";

import { useEffect, useRef } from "react";
import Link from "@/components/locale-link";
import { usePathname } from "@/lib/locale-navigation";
import { ADMIN_PANELS } from "@/lib/admin-panels";
import { ADMIN_ICONS } from "./admin-icons";
import { cn } from "@/lib/utils";

// Side menu on wide screens, a scrollable row of chips on phones.
export default function AdminNav({ leadOnly = false }: { leadOnly?: boolean }) {
  const pathname = usePathname();
  const activeRef = useRef<HTMLAnchorElement>(null);
  // On phones the menu is a scrolling row: bring the current panel into view.
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);
  const isActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav aria-label="Panel admina" className="min-w-0 lg:sticky lg:top-24 lg:self-start">
      <ul className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0">
        {ADMIN_PANELS.filter((p) => !leadOnly || p.lead).map(({ href, icon, title }) => {
          const Icon = ADMIN_ICONS[icon];
          const active = isActive(href);
          return (
            <li key={href} className="shrink-0">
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
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
