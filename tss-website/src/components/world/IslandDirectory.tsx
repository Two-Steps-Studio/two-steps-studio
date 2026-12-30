"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface DirectoryIsland {
  href: string;
  label: string;
  /** Flat department colour with readable text on it (ISLAND_THEME.poster). */
  poster: string;
  /** The newest thing on the island, under the list while the map passes it. */
  highlight?: ReactNode;
}

// The list of departments beside the island map. The islands carry no names
// (kenic, 2026-12-08), so this is where they are named: pointing at either
// one marks the other, and while the map scrolls by, the list follows it.
export function IslandDirectory({ islands, label, children }: { islands: DirectoryIsland[]; label: string; children: ReactNode }) {
  const map = useRef<HTMLDivElement>(null);
  const [pointed, setPointed] = useState(-1);
  const [passing, setPassing] = useState(-1);
  const active = pointed >= 0 ? pointed : passing;

  // Which island crosses the middle of the screen. Only where the list stands
  // beside the map; on a phone it comes after it.
  useEffect(() => {
    if (!window.matchMedia("(min-width: 1024px)").matches) return;
    const els = [...(map.current?.querySelectorAll("[data-island]") ?? [])];
    const seen = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).at(-1);
        if (hit) setPassing(els.indexOf(hit.target));
      },
      { rootMargin: "-45% 0px -50% 0px" }
    );
    els.forEach((el) => seen.observe(el));
    return () => seen.disconnect();
  }, []);

  // Scrolling slides the islands under a resting mouse. That is not pointing:
  // without this the map kept dimming and lighting up all the way down.
  useEffect(() => {
    const onScroll = () => {
      if (map.current?.matches(":hover")) setPointed(-1);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    map.current?.querySelectorAll("[data-island]").forEach((el, i) => {
      el.toggleAttribute("data-dimmed", pointed >= 0 && i !== pointed);
    });
  }, [pointed]);

  const islandUnder = (target: EventTarget) => {
    const el = target instanceof Element ? target.closest("[data-island]") : null;
    return el ? Number(el.getAttribute("data-island")) : -1;
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-10 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div ref={map} onPointerMove={(e) => e.pointerType === "mouse" && setPointed(islandUnder(e.target))} onPointerLeave={() => setPointed(-1)}>
        {children}
      </div>
      <nav aria-label={label} className="self-start lg:sticky lg:top-28" onPointerLeave={() => setPointed(-1)}>
        <ul className="border-t-2 border-[var(--text)]">
          {islands.map((s, i) => (
            <li key={s.href} className="border-b-2 border-[var(--text)]">
              <Link
                href={s.href}
                onPointerEnter={(e) => e.pointerType === "mouse" && setPointed(i)}
                onFocus={() => setPointed(i)}
                onBlur={() => setPointed(-1)}
                className={cn(
                  "block px-4 py-5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--text)]",
                  i === active && s.poster
                )}
              >
                <span className="font-display text-3xl leading-none">{s.label}</span>
              </Link>
            </li>
          ))}
        </ul>
        {islands[active]?.highlight && (
          <div key={active} className="mt-5 animate-in fade-in-0 duration-300 max-lg:hidden">
            {islands[active].highlight}
          </div>
        )}
      </nav>
    </div>
  );
}
