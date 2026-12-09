"use client";

import { useEffect, useState } from "react";
import type { Point } from "./city-layout";
import { Walker } from "./Walker";

type Sprite = { look: string; name: string; color: string | null };

/**
 * The signed-in visitor walking the city as their profile island's sprite,
 * with their name in their shop nick colour above it. Guests see nothing.
 */
export function MyWalker({ route, scale }: { route: readonly Point[]; scale: number }) {
  const [sprite, setSprite] = useState<Sprite | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/user/sprite", { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((s: Sprite | null) => s && setSprite(s))
      .catch(() => {});
    return () => ctrl.abort();
  }, []);

  if (!sprite) return null;
  const size = 100 * scale;
  return (
    <Walker look={sprite.look} route={route} offset={0} scale={scale}>
      <text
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
