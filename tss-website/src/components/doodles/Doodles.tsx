import { useId, type SVGProps } from "react";
import { cn } from "@/lib/utils";
import { WalkerArt } from "@/components/world/WalkerArt";

// Small hand-drawn ornaments in the same ink line style as the island art.
// They take the text colour (currentColor), so an island's ink class tints
// them. Purely decorative: always aria-hidden. Each one has one job; use
// the island art files for anything bigger.

type P = SVGProps<SVGSVGElement>;
const line = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const;
const base = (className?: string) => cn("pointer-events-none select-none", className);

/** A puffy cloud outline. */
export function Cloud({ className, ...p }: P) {
  return (
    <svg viewBox="0 0 90 44" aria-hidden="true" className={base(className)} {...p}>
      <path d="M8 36 Q2 26 14 22 Q14 8 30 10 Q38 0 52 6 Q66 2 70 16 Q86 16 84 30 Q84 38 74 38 H14 Q8 38 8 36 Z" fill="var(--card-bg)" stroke="currentColor" strokeWidth={2.2} strokeLinejoin="round" />
      <path d="M30 18 q6 -4 12 0" {...line} strokeWidth={1.4} />
    </svg>
  );
}

/** Ground line with grass tufts and the odd flower; tiles horizontally. */
export function GrassLine({ className, ...p }: P) {
  // Two grass lines on one page (home + footer) must not share a pattern id.
  const id = `doodle-grass-${useId()}`;
  return (
    // No viewBox: the pattern tiles in real pixels at any width.
    <svg height="28" aria-hidden="true" className={base(className)} {...p}>
      <defs>
        <pattern id={id} width="200" height="28" patternUnits="userSpaceOnUse">
          <path d="M0 24 H200" {...line} strokeWidth={2.2} />
          <path d="M14 24 l3 -9 l3 9 l3 -7 M60 24 l2 -6 l2 6 M96 24 l3 -10 l3 10 l3 -6 M150 24 l2 -7 l2 7 M182 24 l3 -8 l3 8" {...line} strokeWidth={1.6} />
          <path d="M124 24 v-12" {...line} strokeWidth={1.6} />
          <circle cx="124" cy="9" r="3.6" fill="var(--card-bg)" stroke="currentColor" strokeWidth={1.6} />
          <path d="M40 24 q4 -6 9 0" {...line} strokeWidth={1.4} />
        </pattern>
      </defs>
      <rect width="100%" height="28" fill={`url(#${id})`} />
    </svg>
  );
}

/** A walker from the island city, standing (or bobbing, with `walk`). */
export function MiniSprite({
  look = "plain",
  walk = false,
  face,
  className,
}: {
  look?: "plain" | "games" | "records" | "dev" | "studio" | "films";
  walk?: boolean;
  /** One of FACE (WalkerArt); happy by default. */
  face?: number;
  className?: string;
}) {
  return (
    <svg viewBox="-50 -90 100 100" overflow="visible" aria-hidden="true" className={base(className)}>
      <g className={walk ? "city-walker" : undefined}>
        <WalkerArt look={look} x={-50} y={-90} size={100} face={face} />
      </g>
    </svg>
  );
}
