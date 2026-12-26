"use client";

import Link from "@/components/locale-link";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-translation";
import { usePathname } from "@/lib/locale-navigation";
import { ISLAND_SECTIONS, isActivePath, type Island } from "@/lib/navigation";
import { ISLAND_THEME } from "./island-theme";

// The pages of an island (Muzyka / Podcasty / Beaty / Wtyczki on Records)
// as pills, with the open one filled in.
export function IslandSubnav({ island, className }: { island: Island; className?: string }) {
  const { t } = useLanguage();
  const pathname = usePathname();
  const sections = ISLAND_SECTIONS[island];
  if (sections.length === 0) return null;

  return (
    <nav aria-label={t.islandPage.sections} className={cn("flex flex-wrap gap-2", ISLAND_THEME[island].accent, className)}>
      {sections.map((section) => {
        const active = isActivePath(pathname, section.href);
        return (
          <Link
            key={section.href}
            href={section.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex items-center rounded-full border-2 border-[var(--text)] px-4 py-2 text-sm font-semibold transition-transform hover:-translate-y-0.5",
              active ? "bg-[var(--text)] text-[var(--bg)]" : "bg-[var(--card-bg)] shadow-[3px_3px_0_var(--accent)]"
            )}
          >
            {section.label(t)}
          </Link>
        );
      })}
    </nav>
  );
}
