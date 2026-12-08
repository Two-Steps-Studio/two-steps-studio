import { artSrc } from "@/lib/art";
import { layoutCity, pathD, pathLength, type IslandKind, type Point } from "./city-layout";
import { CityViewport } from "./CityViewport";
import { RopeBridge } from "./RopeBridge";

// The Discover city: the island line art laid out by layoutCity(), rope
// bridges between neighbours and sprites walking the streets (SVG
// animateMotion, so no JS runs per frame). Island art comes from artSrc(),
// so kenic's painted islands replace the line art by file name. Each island
// sits in a soft glow of its department colour.

export interface CityIsland {
  kind: IslandKind;
  label: string;
  href?: string;
}

const ART = "/art/lineart";
const GLOW: Record<IslandKind, string> = {
  studio: "var(--color-ocean-art)",
  games: "var(--color-games-art)",
  records: "var(--color-records-art)",
  films: "var(--color-films-art)",
  dev: "var(--color-dev-art)",
};
const SPEED = 55; // city units per second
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

function Walker({ look, route, offset, scale }: { look: string; route: readonly Point[]; offset: number; scale: number }) {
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
      <g className="city-walker">
        <use href={`${ART}/walkers.svg#walker-${look}`} x={-size / 2} y={-0.9 * size} width={size} height={size} />
      </g>
    </g>
  );
}

export function IslandCity({ islands, label, seed = 7 }: { islands: CityIsland[]; label: string; seed?: number }) {
  const city = layoutCity(islands.map((s) => s.kind), seed);
  // The island files keep room above the ground for tall props; the
  // tallest one ends well below that, so crop the empty sky.
  const top = Math.min(...city.islands.map((s) => s.y)) + SKY;
  return (
    <CityViewport label={label}>
      <svg
        viewBox={`-40 ${top} ${city.width + 80} ${city.height - top}`}
        className="block h-[52vh] max-h-[860px] min-h-[340px] md:h-[64vh] w-auto max-w-none select-none"
      >
        <defs>
          {city.islands.map((s) => (
            <radialGradient key={s.kind} id={`glow-${s.kind}`}>
              <stop offset="0%" style={{ stopColor: GLOW[s.kind], stopOpacity: 0.55 }} />
              <stop offset="60%" style={{ stopColor: GLOW[s.kind], stopOpacity: 0.18 }} />
              <stop offset="100%" style={{ stopColor: GLOW[s.kind], stopOpacity: 0 }} />
            </radialGradient>
          ))}
        </defs>
        <g aria-hidden="true">
          {city.islands.map((s) => (
            <ellipse key={s.kind} cx={s.x + s.width / 2} cy={s.y + s.height * 0.5} rx={s.width * 0.62} ry={s.height * 0.46} fill={`url(#glow-${s.kind})`} />
          ))}
        </g>
        {city.islands.map((s, i) => {
          const art = <image href={artSrc(`island-${s.kind}`)} x={s.x} y={s.y} width={s.width} height={s.height} />;
          const href = islands[i].href;
          return href ? (
            <a key={s.kind} href={href} aria-label={islands[i].label} className="city-island">
              <title>{islands[i].label}</title>
              {art}
            </a>
          ) : (
            <g key={s.kind}>{art}</g>
          );
        })}
        {city.bridges.map((b, i) => (
          <RopeBridge key={i} {...b} />
        ))}
        <g aria-hidden="true">
          {walkers.map((w, i) => {
            const route = w.island === undefined ? city.route : city.islands[w.island]?.street;
            return route ? <Walker key={i} look={w.look} route={route} offset={w.offset} scale={city.spriteScale} /> : null;
          })}
        </g>
      </svg>
    </CityViewport>
  );
}
