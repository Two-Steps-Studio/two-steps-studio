"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { UI_PREFS_EVENT, animationsOff } from "@/lib/storage";

// Frame around the island map. The map fits the page width and runs top to
// bottom, so the page's own scroll moves through it. Pauses the SVG's
// walkers under reduced motion, which SMIL animations don't respect on
// their own, and when the "Animacje" switch in Settings is off.
export function CityViewport({ label, children }: { label: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const svg = box.current?.querySelector("svg");
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => (query.matches || animationsOff() ? svg?.pauseAnimations() : svg?.unpauseAnimations());
    apply();
    query.addEventListener("change", apply);
    window.addEventListener(UI_PREFS_EVENT, apply);
    return () => {
      query.removeEventListener("change", apply);
      window.removeEventListener(UI_PREFS_EVENT, apply);
    };
  }, []);

  return (
    <div ref={box} role="region" aria-label={label} className="city-viewport mx-auto w-full max-w-5xl">
      {children}
    </div>
  );
}
