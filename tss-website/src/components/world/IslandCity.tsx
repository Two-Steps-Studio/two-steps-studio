import { preload } from "react-dom";
import { artSrc } from "@/lib/art";
import { layoutCity, type IslandKind } from "./city-layout";
import { CityViewport } from "./CityViewport";
import { RopeBridge } from "./RopeBridge";
import { Walker } from "./Walker";
import { makeTrack, sampleTrack } from "./walker-sim";
import { MyWalker } from "./MyWalker";

// The Discover map: the island line art laid out top to bottom by
// layoutCity(), rope bridges between neighbours and sprites on the streets.
// Drawn here on the server; city-life.ts (started by CityViewport) makes the
// islands float and the sprites walk, work and react to the cursor. Island
// art comes from artSrc(), so kenic's painted islands replace the line art
// by file name.

export interface CityIsland {
  kind: IslandKind;
  label: string;
  href?: string;
}

const SKY = 150; // empty room above the tallest prop in each island file

const walkers: { look: string; island?: number; offset: number }[] = [
  { look: "plain", offset: 0.1 },
  { look: "games", offset: 0.45 },
  { look: "records", offset: 0.8 },
  { look: "studio", island: 0, offset: 0.3 },
  { look: "games", island: 1, offset: 0.7 },
  { look: "records", island: 2, offset: 0.2 },
  { look: "films", island: 3, offset: 0.4 },
  { look: "dev", island: 4, offset: 0.55 },
  { look: "films", offset: 0.65 },
];

export function IslandCity({ islands, label, seed = 7 }: { islands: CityIsland[]; label: string; seed?: number }) {
  // The largest thing on the first screen. Browsers find an <image> in SVG late.
  preload(artSrc(`island-${islands[0].kind}`), { as: "image", fetchPriority: "high" });
  const city = layoutCity(islands.map((s) => s.kind), seed);
  // The island files keep room above the ground for tall props; the
  // tallest one ends well below that, so crop the empty sky.
  const top = Math.min(...city.islands.map((s) => s.y)) + SKY;
  const start = (track: string, offset: number) => {
    const t = track === "route" ? makeTrack(city.route, city.routeOwners) : makeTrack(city.islands[Number(track)].street, []);
    const p = sampleTrack(t, offset * t.length);
    return [p.x, p.y] as const;
  };
  return (
    <CityViewport label={label} city={city}>
      <svg
        viewBox={`-40 ${top} ${city.width + 80} ${city.height - top}`}
        className="block h-auto w-full select-none"
      >
        {/* Each bridge right after the island it leaves from, so the next
            island, nearer the viewer, overlaps its lower end. */}
        {city.islands.map((s, i) => {
          const art = <image href={artSrc(`island-${s.kind}`)} x={s.x} y={s.y} width={s.width} height={s.height} />;
          const href = islands[i].href;
          const bridge = city.bridges[i] && (
            <g data-bridge={i}>
              <RopeBridge {...city.bridges[i]} />
            </g>
          );
          return (
            <g key={s.kind}>
              <g data-island={i}>
                {href ? (
                  <a href={href} aria-label={islands[i].label} className="city-island">
                    <title>{islands[i].label}</title>
                    {art}
                  </a>
                ) : (
                  art
                )}
              </g>
              {bridge}
            </g>
          );
        })}
        <g aria-hidden="true">
          {walkers.map((w, i) => {
            const track = w.island === undefined ? "route" : String(w.island);
            if (track !== "route" && !city.islands[Number(track)]) return null;
            return <Walker key={i} id={String(i)} look={w.look} track={track} offset={w.offset} at={start(track, w.offset)} scale={city.spriteScale} />;
          })}
          {/* The signed-in visitor's own sprite, loaded in the browser so the page stays static. */}
          <MyWalker at={start("route", 0)} scale={city.spriteScale} />
        </g>
        {/* Notes, sparks and hearts floating up from the sprites (city-life.ts). */}
        <g data-puffs aria-hidden="true" className="city-puffs" />
      </svg>
    </CityViewport>
  );
}
