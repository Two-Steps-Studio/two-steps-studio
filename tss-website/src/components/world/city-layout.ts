import meta from "./island-meta.json";

// Lays the island art out as one city: islands in a row at seeded heights,
// a rope bridge generated between each pair of neighbours, and one walkable
// route (street -> bridge -> street ...) for the sprites. Pure and seeded, so
// the server and the browser draw the same city. Island geometry comes from
// scripts/art/islands_v2.py (island-meta.json) - regenerate both together.

export type IslandKind = keyof typeof meta;
export type Point = readonly [number, number];

export interface PlacedIsland {
  kind: IslandKind;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Where the island's name goes: under the front rim, on the rock. */
  label: Point;
  /** Street centre line in city coordinates, left to right. */
  street: Point[];
}

export interface Bridge {
  /** Walkable deck, from the left island's street end to the right one's. */
  deck: Point[];
  /** Hand rope, hanging between the two posts. */
  rope: Point[];
}

export interface City {
  width: number;
  height: number;
  islands: PlacedIsland[];
  bridges: Bridge[];
  /** Whole walk across the city, first island's street to the last one's. */
  route: Point[];
  /** Walker size the art was drawn for. */
  spriteScale: number;
}

const GAP = [150, 230] as const;
const LIFT = 130;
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

function sag(a: Point, b: Point, depth: number, steps = 12): Point[] {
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
  const bridges: Bridge[] = [];
  let right: Point | null = null;

  kinds.forEach((kind, i) => {
    const m = meta[kind];
    const gap = GAP[0] + (GAP[1] - GAP[0]) * rand();
    const x = right ? right[0] + gap - m.anchors.left[0] : 0;
    const y = (i % 2 ? 1 : -1) * LIFT * (0.45 + 0.55 * rand());
    const street = m.street.map(([sx, sy]) => [x + sx, y + sy] as const);
    if (right) {
      const to = street[0];
      const depth = 0.08 * Math.hypot(to[0] - right[0], to[1] - right[1]) + 12;
      bridges.push({
        deck: sag(right, to, depth),
        rope: sag([right[0], right[1] - POST], [to[0], to[1] - POST], depth * 0.8),
      });
    }
    const label: Point = [x + m.ground.cx, y + m.ground.cy + m.ground.ry + 110];
    islands.push({ kind, x, y, width: m.width, height: m.height, label, street });
    right = street[street.length - 1];
  });

  // Shift so the city starts at y = 0.
  const top = Math.min(...islands.map((s) => s.y));
  const shift = (p: Point): Point => [p[0], p[1] - top];
  for (const s of islands) {
    s.y -= top;
    s.label = shift(s.label);
    s.street = s.street.map(shift);
  }
  for (const b of bridges) {
    b.deck = b.deck.map(shift);
    b.rope = b.rope.map(shift);
  }

  const route: Point[] = [];
  islands.forEach((s, i) => {
    route.push(...s.street);
    if (bridges[i]) route.push(...bridges[i].deck.slice(1, -1));
  });

  const last = islands[islands.length - 1];
  return {
    width: last ? last.x + last.width : 0,
    height: Math.max(0, ...islands.map((s) => s.y + s.height)),
    islands,
    bridges,
    route,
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
