"use client";

import { useRef } from "react";
import { ChevronRight } from "lucide-react";
import Link from "@/components/locale-link";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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

/** One link of the sidebar. An island's pages open beside it: on hover, or
 *  with the arrow, for a finger and for the keyboard. */
export function SidebarItem({ item, pathname, open, onOpen, onNavigate }: {
  item: NavItem;
  pathname: string;
  open: boolean;
  /** Opens or closes this island's pages; `delay` lets the mouse travel to them. */
  onOpen: (open: boolean, delay?: number) => void;
  onNavigate: () => void;
}) {
  const { t } = useLanguage();
  // Hover must not take the focus away from whatever is being typed in.
  const byHover = useRef(false);
  const active = isActivePath(pathname, item.href);
  const island = item.island ? ISLAND_CLASSES[item.island] : null;
  const sections = item.island ? ISLAND_SECTIONS[item.island] : [];
  const label = t.nav[item.labelKey];

  const link = (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(ROW, FOCUS, active ? island?.active ?? "bg-ocean-bg text-ocean-ink" : cn(IDLE, open && "bg-[var(--surface-hover)] text-[var(--text)]"))}
    >
      <span className={cn(TILE, island ? (active ? island.poster : island.active) : !active && "bg-[var(--surface-hover)]")}>
        <item.icon className="size-4" strokeWidth={2.25} aria-hidden />
      </span>
      <span className="truncate">{label}</span>
    </Link>
  );

  if (sections.length === 0) return <li className="flex">{link}</li>;

  const hover = (next: boolean, delay: number) => (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    if (next && !open) byHover.current = true;
    onOpen(next, delay);
  };

  return (
    <Popover open={open} onOpenChange={(next) => onOpen(next)}>
      <PopoverAnchor asChild>
        <li className="relative flex" onPointerEnter={hover(true, 80)} onPointerLeave={hover(false, 180)}>
          {link}
          <PopoverTrigger
            aria-label={t.nav.islandPages.replace("{island}", label)}
            onClick={(e) => {
              // Already open under the mouse: a click must not shut it.
              e.preventDefault();
              byHover.current = false;
              onOpen(true);
            }}
            className={cn("absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-xl", FOCUS, active ? "text-[var(--text)]" : "text-[var(--text-muted)]")}
          >
            <ChevronRight className="size-4" aria-hidden />
          </PopoverTrigger>
        </li>
      </PopoverAnchor>
      <PopoverContent
        side="right"
        align="start"
        aria-label={label}
        onPointerEnter={hover(true, 0)}
        onPointerLeave={hover(false, 180)}
        onOpenAutoFocus={(e) => byHover.current && e.preventDefault()}
        onCloseAutoFocus={(e) => byHover.current && e.preventDefault()}
        className="w-44 rounded-xl bg-[var(--card-bg)] p-1.5 backdrop-blur-none supports-[backdrop-filter]:bg-[var(--card-bg)]"
      >
        <ul>
          {sections.map((section) => {
            const current = isActivePath(pathname, section.href);
            return (
              <li key={section.href}>
                <Link
                  href={section.href}
                  onClick={() => {
                    onOpen(false);
                    onNavigate();
                  }}
                  aria-current={current ? "page" : undefined}
                  className={cn("block rounded-lg px-3 py-2 text-sm font-semibold transition-colors", FOCUS, current ? island?.active : IDLE)}
                >
                  {section.label(t)}
                </Link>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
