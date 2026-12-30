"use client";

import { useId } from "react";
import { ChevronDown } from "lucide-react";
import Link from "@/components/locale-link";
import { useLanguage } from "@/hooks/use-translation";
import { ISLAND_CLASSES, ISLAND_SECTIONS, isActivePath, type NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-ring)]";
const IDLE = "text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]";
// Every icon sits on the same tile, so the names line up in one column.
const ROW = "flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1.5 text-sm font-semibold transition-colors";
const TILE = "flex size-8 shrink-0 items-center justify-center rounded-lg";

/** A line of the sidebar outside the main list (admin panel, settings). */
export function sidebarRow(active: boolean) {
  return { row: cn(ROW, FOCUS, active ? "bg-ocean-bg text-ocean-ink" : IDLE), tile: TILE };
}

/** One link of the sidebar. An island's pages unfold under it, inside the
 *  menu: by themselves on that island, elsewhere with the arrow. */
export function SidebarItem({ item, pathname, open, onToggle, onNavigate }: {
  item: NavItem;
  pathname: string;
  open: boolean;
  onToggle: () => void;
  onNavigate: () => void;
}) {
  const { t } = useLanguage();
  const pagesId = useId();
  const active = isActivePath(pathname, item.href);
  const island = item.island ? ISLAND_CLASSES[item.island] : null;
  const sections = item.island ? ISLAND_SECTIONS[item.island] : [];
  const label = t.nav[item.labelKey];
  // On a page inside the island only that page is filled in, not both lines.
  const inside = sections.some((section) => isActivePath(pathname, section.href));
  const here = active || inside;

  const link = (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active && !inside ? "page" : undefined}
      className={cn(ROW, FOCUS, here && !inside ? island?.active ?? "bg-ocean-bg text-ocean-ink" : IDLE, inside && "text-[var(--text)]")}
    >
      <span className={cn(TILE, island ? (here ? island.poster : island.active) : !active && "bg-[var(--surface-hover)]")}>
        <item.icon className="size-4" strokeWidth={2.25} aria-hidden />
      </span>
      <span className="truncate">{label}</span>
    </Link>
  );

  if (sections.length === 0) return <li className="flex">{link}</li>;

  return (
    <li>
      <div className="relative flex">
        {link}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={pagesId}
          aria-label={t.nav.islandPages.replace("{island}", label)}
          className={cn("absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-xl transition-colors hover:text-[var(--text)]", FOCUS, here ? "text-[var(--text)]" : "text-[var(--text-muted)]")}
        >
          <ChevronDown className={cn("size-4 transition-transform duration-200", !open && "-rotate-90")} aria-hidden />
        </button>
      </div>
      <div id={pagesId} inert={!open} className={cn("grid transition-[grid-template-rows] duration-200 ease-out", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
        {/* The line runs down from the middle of the icon above. */}
        <ul className="ml-[1.3125rem] overflow-hidden border-l-2 border-[var(--border-color)] pl-3">
          {sections.map((section) => {
            const current = isActivePath(pathname, section.href);
            return (
              <li key={section.href} className="pt-0.5">
                <Link
                  href={section.href}
                  onClick={onNavigate}
                  aria-current={current ? "page" : undefined}
                  className={cn("block truncate rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-ring)]", current ? island?.active : IDLE)}
                >
                  {section.label(t)}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </li>
  );
}
