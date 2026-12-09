"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { UI_PREFS_EVENT, animationsOff } from "@/lib/storage";

// Scroll box around the city. The city is wider than the screen so the
// islands can be big: it scrolls sideways (touch, trackpad, scrollbar) and
// a mouse can drag it. Also pauses the SVG's walkers under reduced motion,
// which SMIL animations don't respect on their own, and when the
// "Animacje" switch in Settings is off.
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

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let startX = 0;
    let startScroll = 0;
    let dragging = false;
    let moved = false;
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      e.preventDefault(); // no native drag of the island links and images
      dragging = true;
      moved = false;
      startX = e.clientX;
      startScroll = el.scrollLeft;
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 5) moved = true;
      if (moved) el.scrollLeft = startScroll - dx;
    };
    const up = () => {
      dragging = false;
    };
    // A drag that ends over an island must not open it.
    const click = (e: MouseEvent) => {
      if (moved) {
        e.preventDefault();
        e.stopPropagation();
        moved = false;
      }
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    el.addEventListener("click", click, true);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      el.removeEventListener("click", click, true);
    };
  }, []);

  return (
    <div
      ref={box}
      role="region"
      aria-label={label}
      tabIndex={0}
      className="city-viewport -mx-4 cursor-grab overflow-x-auto overflow-y-hidden overscroll-x-contain active:cursor-grabbing md:-mx-8"
    >
      {children}
    </div>
  );
}
