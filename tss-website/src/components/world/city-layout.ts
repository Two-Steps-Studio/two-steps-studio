import meta from "./island-meta.json";

// Lays the island art out as one map, top to bottom: islands zigzag between
// two overlapping columns, each one a step lower than the last, and a rope
// bridge runs from an island's inner rim down to the next one's. The sprites'
// route walks each street out and back to the rim its next bridge leaves
// from. Islands float a little in the browser (city-life.ts); routeOwners
// says which island each route point rides on, so walkers move with them.
// Pure and seeded, so the server and the browser draw the same map. Island
// geometry comes from scripts/art/islands_v2.py (island-meta.json) -
// regenerate both together.

export type IslandKind = keyof typeof meta;
export type Point = readonly [number, number];

export interface PlacedIsland {
  kind: IslandKind;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Street centre line in map coordinates, left to right. */
  street: Point[];
}

export interface Bridge {
  /** Walkable deck, from one island's inner street end down to the next one's. */
  deck: Point[];
  /** Hand rope, hanging between the two posts. */
  rope: Point[];
}

export interface City {
  width: number;
  height: number;
  islands: PlacedIsland[];
  bridges: Bridge[];
  /** Whole walk down the map, first island's street to the last one's. */
  route: Point[];
  /**
   * Which island each route point stands on: i on island i's street,
   * i + t on the bridge from island i to i + 1 (t = 0..1, linear in x), so
   * a walker can follow islands that float independently.
   */
  routeOwners: number[];
  /** Walker size the art was drawn for. */
  spriteScale: number;
}

const SHIFT = 760; // right column's offset; the columns overlap by ~420 units
const STEP = [560, 620] as const; // vertical drop from one island to the next
const POST = 70;

function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sag(a: Point, b: Point, depth: number, steps = 24): Point[] {
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2 + depth * 2;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const u = 1 - t;
    return [u * u * a[0] + 2 * u * t * mx + t * t * b[0], u * u * a[1] + 2 * u * t * my + t * t * b[1]] as const;
  });
}

export function layoutCity(kinds: readonly IslandKind[], seed = 7): City {
  const rand = random(seed);
  const islands: PlacedIsland[] = [];
  let y = 0;
  kinds.forEach((kind, i) => {
    const m = meta[kind];
    if (i) y += STEP[0] + (STEP[1] - STEP[0]) * rand();
    const x = (i % 2) * SHIFT;
    islands.push({ kind, x, y, width: m.width, height: m.height, street: m.street.map(([sx, sy]) => [x + sx, y + sy] as const) });
  });

  // Left-column islands send their bridge from the right rim, right-column
  // ones from the left rim, so every bridge stays in the gap between columns.
  const inner = (s: PlacedIsland, i: number): Point[] => (i % 2 ? s.street : [...s.street].reverse());
  const bridges: Bridge[] = islands.slice(1).map((next, i) => {
    const from = inner(islands[i], i)[0];
    const to = inner(next, i + 1)[0];
    const depth = 0.04 * Math.hypot(to[0] - from[0], to[1] - from[1]) + 12;
    return {
      deck: sag(from, to, depth),
      rope: sag([from[0], from[1] - POST], [to[0], to[1] - POST], depth * 0.8),
    };
  });

  // The first street is walked towards its bridge; every later one from the
  // rim its bridge lands on to the far end and, unless it is the last, back.
  const route: Point[] = [];
  const routeOwners: number[] = [];
  const walk = (pts: readonly Point[], owner: (k: number) => number) =>
    pts.forEach((p, k) => {
      route.push(p);
      routeOwners.push(owner(k));
    });
  islands.forEach((s, i) => {
    const out = inner(s, i);
    if (i === 0) walk([...out].reverse(), () => i);
    else {
      walk(out, () => i);
      if (bridges[i]) walk([...out].reverse().slice(1), () => i);
    }
    const deck = bridges[i]?.deck;
    if (deck) walk(deck.slice(1, -1), (k) => i + (k + 1) / (deck.length - 1));
  });

  return {
    width: Math.max(0, ...islands.map((s) => s.x + s.width)),
    height: Math.max(0, ...islands.map((s) => s.y + s.height)),
    islands,
    bridges,
    route,
    routeOwners,
    spriteScale: meta[kinds[0]]?.sprite ?? 1,
  };
}

export function pathD(points: readonly Point[]): string {
  return points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
}

export function pathLength(points: readonly Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  return total;
}
