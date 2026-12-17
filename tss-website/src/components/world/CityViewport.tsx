"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { UI_PREFS_EVENT, animationsOff } from "@/lib/storage";
import type { City } from "./city-layout";
import { CITY_WALKER_ADDED, startCityLife } from "./city-life";

// Frame around the island map. The map fits the page width and runs top to
// bottom, so the page's own scroll moves through it. Starts the map's
// animation (city-life.ts) and keeps it still under reduced motion and when
// the "Animacje" switch in Settings is off.
export function CityViewport({ label, city, children }: { label: string; city: City; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    const svg = el?.querySelector("svg");
    if (!el || !svg) return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const life = startCityLife(svg, city, () => query.matches || animationsOff());
    const sync = () => life.sync();
    query.addEventListener("change", life.restart);
    window.addEventListener(UI_PREFS_EVENT, life.restart);
    el.addEventListener(CITY_WALKER_ADDED, sync);
    return () => {
      life.stop();
      query.removeEventListener("change", life.restart);
      window.removeEventListener(UI_PREFS_EVENT, life.restart);
      el.removeEventListener(CITY_WALKER_ADDED, sync);
    };
  }, [city]);

  return (
    <div ref={box} role="region" aria-label={label} className="city-viewport mx-auto w-full max-w-5xl">
      {children}
    </div>
  );
}
