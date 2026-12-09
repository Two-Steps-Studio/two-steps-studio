import { artSrc } from "@/lib/art";
import { layoutCity, type IslandKind } from "./city-layout";
import { CityViewport } from "./CityViewport";
import { RopeBridge } from "./RopeBridge";
import { Walker } from "./Walker";
import { MyWalker } from "./MyWalker";

// The Discover map: the island line art laid out top to bottom by
// layoutCity(), rope bridges between neighbours and sprites walking the streets (SVG
// animateMotion, so no JS runs per frame). Island art comes from artSrc(),
// so kenic's painted islands replace the line art by file name.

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
  const city = layoutCity(islands.map((s) => s.kind), seed);
  // The island files keep room above the ground for tall props; the
  // tallest one ends well below that, so crop the empty sky.
  const top = Math.min(...city.islands.map((s) => s.y)) + SKY;
  return (
    <CityViewport label={label}>
      <svg
        viewBox={`-40 ${top} ${city.width + 80} ${city.height - top}`}
        className="block h-auto w-full select-none"
      >
        {/* Each bridge right after the island it leaves from, so the next
            island, nearer the viewer, overlaps its lower end. */}
        {city.islands.map((s, i) => {
          const art = <image href={artSrc(`island-${s.kind}`)} x={s.x} y={s.y} width={s.width} height={s.height} />;
          const href = islands[i].href;
          const bridge = city.bridges[i] && <RopeBridge {...city.bridges[i]} />;
          return href ? (
            <g key={s.kind}>
              <a href={href} aria-label={islands[i].label} className="city-island">
                <title>{islands[i].label}</title>
                {art}
              </a>
              {bridge}
            </g>
          ) : (
            <g key={s.kind}>
              {art}
              {bridge}
            </g>
          );
        })}
        <g aria-hidden="true">
          {walkers.map((w, i) => {
            const route = w.island === undefined ? city.route : city.islands[w.island]?.street;
            return route ? <Walker key={i} look={w.look} route={route} offset={w.offset} scale={city.spriteScale} /> : null;
          })}
          {/* The signed-in visitor's own sprite, loaded in the browser so the page stays static. */}
          <MyWalker route={city.route} scale={city.spriteScale} />
        </g>
      </svg>
    </CityViewport>
  );
}
