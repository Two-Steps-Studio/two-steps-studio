"use client";

import { useEffect, useRef, useState } from "react";
import { CITY_WALKER_ADDED } from "./city-life";
import type { Point } from "./city-layout";
import { Walker } from "./Walker";

type Sprite = { look: string; name: string; color: string | null; frame: string | null };

// An equipped avatar frame (shop "frame" items) shows as a flat ring under
// the sprite's feet, in the frame's main colour.
const FRAME_RING: Record<string, string> = {
  "frame-bronze": "#c98a4b",
  "frame-silver": "#9a9a9a",
  "frame-gold": "#ffcb2f",
  "frame-general": "#1bbdbd",
  "frame-rgb": "#ad83f8",
};

/**
 * The signed-in visitor walking the city as their profile island's sprite,
 * with their name in their shop nick colour above it and their avatar
 * frame as a ring at their feet. Guests see nothing.
 */
export function MyWalker({ at, scale }: { at: Point; scale: number }) {
  const [sprite, setSprite] = useState<Sprite | null>(null);
  const tag = useRef<SVGTextElement>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/user/sprite", { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((s: Sprite | null) => s && setSprite(s))
      .catch(() => {});
    return () => ctrl.abort();
  }, []);

  // Tell the map's animation loop a new walker is in.
  useEffect(() => {
    if (sprite) tag.current?.dispatchEvent(new Event(CITY_WALKER_ADDED, { bubbles: true }));
  }, [sprite]);

  if (!sprite) return null;
  const size = 100 * scale;
  const ring = sprite.frame ? FRAME_RING[sprite.frame] : undefined;
  return (
    <Walker
      id="me"
      look={sprite.look}
      track="route"
      offset={0}
      at={at}
      scale={scale}
      ground={ring && <ellipse cx={0} cy={0.04 * size} rx={0.38 * size} ry={0.1 * size} fill="none" stroke={ring} strokeWidth={5 * scale} />}
    >
      <text
        ref={tag}
        y={-1.0 * size}
        textAnchor="middle"
        fontSize={22 * scale}
        fontWeight={700}
        fill={sprite.color ?? "#1a1a1a"}
        stroke="#ffffff"
        strokeWidth={5 * scale}
        paintOrder="stroke"
      >
        {sprite.name}
      </text>
    </Walker>
  );
}
