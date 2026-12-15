import type { ReactNode } from "react";
import type { Point } from "./city-layout";
import { WalkerArt } from "./WalkerArt";

/**
 * A sprite on the city map, drawn where it starts. city-life.ts finds it by
 * data-walker and moves it along its track (the whole route or one island's
 * street), so the server-rendered map already shows everyone in place.
 */
export function Walker({ id, look, track, offset, at, scale, ground, children }: {
  id: string;
  look: string;
  /** "route" or an island index. */
  track: string;
  offset: number;
  /** Starting point (sampleTrack at offset). */
  at: Point;
  scale: number;
  /** Drawn under the sprite's feet and moving with it. */
  ground?: ReactNode;
  /** Drawn above the sprite and moving with it, e.g. a name tag. */
  children?: ReactNode;
}) {
  const size = 100 * scale;
  return (
    <g data-walker={id} data-look={look} data-track={track} data-offset={offset} transform={`translate(${at[0].toFixed(1)} ${at[1].toFixed(1)})`}>
      {ground}
      <g data-body>
        <g data-step className="city-walker">
          <WalkerArt look={look} x={-size / 2} y={-0.9 * size} size={size} />
        </g>
      </g>
      {children}
    </g>
  );
}
