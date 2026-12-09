import type { ReactNode } from "react";
import { pathD, pathLength, type Point } from "./city-layout";

const ART = "/art/lineart";
const SPEED = 55; // city units per second

/** A sprite walking a street back and forth (SVG animateMotion, no JS per frame). */
export function Walker({ look, route, offset, scale, ground, children }: {
  look: string;
  route: readonly Point[];
  offset: number;
  scale: number;
  /** Drawn under the sprite's feet and moving with it. */
  ground?: ReactNode;
  /** Drawn above the sprite and moving with it, e.g. a name tag. */
  children?: ReactNode;
}) {
  const dur = (2 * pathLength(route)) / SPEED;
  const size = 100 * scale;
  return (
    <g>
      <animateMotion
        dur={`${dur.toFixed(1)}s`}
        begin={`${(-offset * dur).toFixed(1)}s`}
        repeatCount="indefinite"
        path={pathD(route)}
        keyPoints="0;1;0"
        keyTimes="0;0.5;1"
        calcMode="linear"
      />
      {ground}
      <g className="city-walker">
        <use href={`${ART}/walkers.svg#walker-${look}`} x={-size / 2} y={-0.9 * size} width={size} height={size} />
      </g>
      {children}
    </g>
  );
}
