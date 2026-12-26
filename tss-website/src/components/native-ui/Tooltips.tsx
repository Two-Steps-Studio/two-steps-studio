"use client";

import { useEffect, useState } from "react";
import { Bubble } from "./Bubble";

const DELAY_MS = 450;

/**
 * Draws every `title` attribute as our own bubble instead of the browser's
 * grey box: components keep writing title="...". The attribute is taken off
 * while the bubble shows, which is what keeps the browser's own away.
 */
export function Tooltips() {
  const [tip, setTip] = useState<{ anchor: Element; text: string } | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let current: { el: Element; text: string; named: boolean } | null = null;

    const leave = () => {
      clearTimeout(timer);
      if (!current) return;
      const { el, text, named } = current;
      // A re-render may have put a newer title there meanwhile.
      if (!el.hasAttribute("title")) el.setAttribute("title", text);
      if (named) el.removeAttribute("aria-label");
      current = null;
      setTip(null);
    };

    const show = () => {
      const tip = current && { anchor: current.el, text: current.text };
      timer = setTimeout(() => tip?.anchor.isConnected && setTip(tip), DELAY_MS);
    };

    const enter = (target: EventTarget | null) => {
      const el = target instanceof Element ? target.closest("[title]") : null;
      // Still over the same element: its title is off, so closest() misses it.
      if (!el && current && target instanceof Node && current.el.contains(target)) return;
      leave();
      const text = el?.getAttribute("title");
      if (!el || !text || el instanceof HTMLIFrameElement) return;
      // An icon button may have no other name for a screen reader.
      const named = !el.hasAttribute("aria-label") && !el.hasAttribute("aria-labelledby") && !el.textContent?.trim();
      el.removeAttribute("title");
      if (named) el.setAttribute("aria-label", text);
      current = { el, text, named };
      show();
    };

    // Scrolling only puts it off: the pointer (or the focus, which scrolls its
    // element into view) may still be there, and no new event would say so.
    const onScroll = () => {
      if (!current) return;
      clearTimeout(timer);
      setTip(null);
      show();
    };

    const onOver = (e: PointerEvent) => e.pointerType !== "touch" && enter(e.target);
    const onFocus = (e: FocusEvent) => e.target instanceof Element && e.target.matches(":focus-visible") && enter(e.target);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && leave();
    document.addEventListener("pointerover", onOver);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", leave);
    document.addEventListener("pointerdown", leave);
    document.documentElement.addEventListener("pointerleave", leave);
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    document.addEventListener("keydown", onKey);
    return () => {
      leave();
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", leave);
      document.removeEventListener("pointerdown", leave);
      document.documentElement.removeEventListener("pointerleave", leave);
      document.removeEventListener("scroll", onScroll, { capture: true });
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return tip && <Bubble key={tip.text} anchor={tip.anchor} role="tooltip">{tip.text}</Bubble>;
}
