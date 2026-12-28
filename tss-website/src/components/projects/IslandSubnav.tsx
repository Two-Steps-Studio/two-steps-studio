"use client";

import Link from "@/components/locale-link";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-translation";
import { usePathname } from "@/lib/locale-navigation";
import { ISLAND_SECTIONS, isActivePath, type Island } from "@/lib/navigation";
import { ISLAND_THEME } from "./island-theme";

// The pages of an island (Muzyka / Podcasty / Beaty / Wtyczki on Records)
// as tabs, with the open one underlined in the island's colour.
export function IslandSubnav({ island, className }: { island: Island; className?: string }) {
  const { t } = useLanguage();
  const pathname = usePathname();
  const sections = ISLAND_SECTIONS[island];
  if (sections.length === 0) return null;

  return (
    <nav aria-label={t.islandPage.sections} className={cn("flex gap-x-7 overflow-x-auto border-b-2 border-[var(--border-color)] [scrollbar-width:none]", ISLAND_THEME[island].accent, className)}>
      {sections.map((section) => {
        const active = isActivePath(pathname, section.href);
        return (
          <Link
            key={section.href}
            href={section.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex shrink-0 items-center border-b-4 px-0 py-3 font-semibold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--text)]",
              active ? "border-[var(--accent)]" : "border-transparent text-muted-foreground hover:text-[var(--text)]"
            )}
          >
            {section.label(t)}
          </Link>
        );
      })}
    </nav>
  );
}
