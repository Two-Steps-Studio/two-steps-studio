"use client";

import { useEffect } from "react";

// SMIL animations ignore prefers-reduced-motion, so pause the SVG's clock
// when the user asked for less motion (and resume if they change it back).
export function PauseWhenReducedMotion({ targetId }: { targetId: string }) {
  useEffect(() => {
    const svg = document.getElementById(targetId) as SVGSVGElement | null;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => (query.matches ? svg?.pauseAnimations() : svg?.unpauseAnimations());
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, [targetId]);
  return null;
}
