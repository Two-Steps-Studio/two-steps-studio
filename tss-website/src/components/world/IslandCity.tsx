import { layoutCity, pathD, pathLength, type IslandKind, type Point } from "./city-layout";
import { CityViewport } from "./CityViewport";

// The Discover city: the island line art laid out by layoutCity(), rope
// bridges between neighbours and sprites walking the streets (SVG
// animateMotion, so no JS runs per frame). Island art and walkers are plain
// files in public/art/lineart, cached by the browser.

export interface CityIsland {
  kind: IslandKind;
  label: string;
  href?: string;
}

const ART = "/art/lineart";
const INK = "#111";
const SPEED = 55; // city units per second
const SKY = 150; // empty room above the tallest prop in each island file

const walkers: { look: string; island?: number; offset: number }[] = [
  { look: "plain", offset: 0.1 },
  { look: "games", offset: 0.45 },
  { look: "records", offset: 0.8 },
  { look: "studio", island: 0, offset: 0.3 },
  { look: "games", island: 1, offset: 0.7 },
  { look: "records", island: 2, offset: 0.2 },
  { look: "dev", island: 3, offset: 0.55 },
];

function along(points: readonly Point[], every: number) {
  const out: { p: Point; angle: number }[] = [];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1];
    const [bx, by] = points[i];
    const len = Math.hypot(bx - ax, by - ay);
    const angle = Math.atan2(by - ay, bx - ax);
    for (let d = carry; d < len; d += every) {
      out.push({ p: [ax + ((bx - ax) * d) / len, ay + ((by - ay) * d) / len], angle });
    }
    carry = (carry - len) % every;
    if (carry < 0) carry += every;
  }
  return out;
}

function RopeBridge({ deck, rope }: { deck: Point[]; rope: Point[] }) {
  const under = deck.map(([x, y]) => [x, y + 10] as const);
  const ends = [deck[0], deck[deck.length - 1]];
  return (
    <g fill="none" stroke={INK} strokeLinecap="round" strokeLinejoin="round">
      <path d={`${pathD(deck)} ${pathD([...under].reverse()).replace("M", "L")} Z`} fill="#fff" strokeWidth={2.6} />
      {along(deck, 14).map(({ p: [x, y], angle }, i) => (
        <path key={i} d={`M${(x + Math.cos(angle)).toFixed(1)} ${y.toFixed(1)} v10`} strokeWidth={1.4} />
      ))}
      {rope.slice(1, -1).map(([x, y], i) => (
        <path key={i} d={`M${x.toFixed(1)} ${y.toFixed(1)} L${deck[i + 1][0].toFixed(1)} ${deck[i + 1][1].toFixed(1)}`} strokeWidth={1.2} />
      ))}
      <path d={pathD(rope)} strokeWidth={2.4} />
      {ends.map(([x, y], i) => (
        <g key={i}>
          <path d={`M${x} ${y + 8} V${y - 74}`} strokeWidth={5} />
          <circle cx={x} cy={y - 78} r={5} fill="#fff" strokeWidth={2.4} />
        </g>
      ))}
    </g>
  );
}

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
        {city.islands.map((s, i) => {
          const art = (
            <>
              <image href={`${ART}/island-${s.kind}.svg`} x={s.x} y={s.y} width={s.width} height={s.height} />
              <text
                x={s.label[0]}
                y={s.label[1]}
                textAnchor="middle"
                className="font-display"
                fontSize={64}
                fontWeight={700}
                fill={INK}
                stroke="#fff"
                strokeWidth={14}
                paintOrder="stroke"
              >
                {islands[i].label}
              </text>
            </>
          );
          const href = islands[i].href;
          return href ? (
            <a key={s.kind} href={href} className="city-island">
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
