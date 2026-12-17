import type { Point } from "./city-layout";

// What a city walker is doing, frame by frame. Pure (no DOM, randomness
// passed in), so city-life.ts only draws the result and the rules are tested.

export const SPEED = 55; // city units per second

export interface Track {
  pts: readonly Point[];
  /** Island each point stands on, fractional on bridges (City.routeOwners). */
  owners: readonly number[];
  /** Distance along the track at each point. */
  cum: number[];
  length: number;
}

export function makeTrack(pts: readonly Point[], owners: readonly number[]): Track {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  return { pts, owners, cum, length: cum[cum.length - 1] ?? 0 };
}

/** Position at distance d, the island share under it and the segment's x direction. */
export function sampleTrack(t: Track, d: number) {
  const at = Math.min(Math.max(d, 0), t.length);
  let i = 1;
  while (i < t.pts.length - 1 && t.cum[i] < at) i++;
  const span = t.cum[i] - t.cum[i - 1] || 1;
  const k = Math.min(Math.max((at - t.cum[i - 1]) / span, 0), 1);
  const [a, b] = [t.pts[i - 1], t.pts[i]];
  return {
    x: a[0] + (b[0] - a[0]) * k,
    y: a[1] + (b[1] - a[1]) * k,
    owner: t.owners[i - 1] + (t.owners[i] - t.owners[i - 1]) * k,
    dx: b[0] - a[0],
  };
}

/**
 * walk: along the track, back and forth. work: stopped, doing its job.
 * notice: the cursor came close - it stops and looks at it. joy: clicked.
 * greet: met another walker.
 */
export type Mode = "walk" | "work" | "notice" | "joy" | "greet";

export interface WalkerState {
  d: number;
  dir: 1 | -1;
  /** Which way the sprite looks: 1 right, -1 left. */
  facing: 1 | -1;
  mode: Mode;
  /** Seconds left in the current mode (notice: left after the cursor goes). */
  timer: number;
  /** Seconds of walking before the next work stop. */
  nextStop: number;
  greetCooldown: number;
}

export function newWalker(track: Track, offset: number, rand: () => number): WalkerState {
  return { d: offset * track.length, dir: 1, facing: 1, mode: "walk", timer: 0, nextStop: 2 + rand() * 8, greetCooldown: 0 };
}

const LINGER = 0.7; // seconds a walker keeps looking after the cursor leaves

export interface StepInput {
  /** Cursor close to this walker; its x offset from the walker. */
  near: boolean;
  cursorDx: number;
  rand: () => number;
}

/** Advances one walker by dt seconds, in place. */
export function stepWalker(w: WalkerState, t: Track, dt: number, input: StepInput): void {
  w.greetCooldown -= dt;
  if (input.near && w.mode !== "joy") {
    w.mode = "notice";
    w.timer = LINGER;
    if (Math.abs(input.cursorDx) > 4) w.facing = input.cursorDx > 0 ? 1 : -1;
    return;
  }
  if (w.mode !== "walk") {
    w.timer -= dt;
    if (w.timer > 0) return;
    if (w.mode === "work") w.nextStop = 6 + input.rand() * 8;
    w.mode = "walk";
  }

  w.d += w.dir * SPEED * dt;
  if (w.d >= t.length) [w.d, w.dir] = [t.length, -1];
  else if (w.d <= 0) [w.d, w.dir] = [0, 1];
  const here = sampleTrack(t, w.d);
  if (Math.abs(here.dx) > 1) w.facing = here.dx * w.dir > 0 ? 1 : -1;

  // Work stops happen on an island, never halfway across a bridge.
  w.nextStop -= dt;
  if (w.nextStop <= 0 && Number.isInteger(here.owner)) {
    w.mode = "work";
    w.timer = 3 + input.rand() * 3;
  }
}

/** Clicked: a happy hop, then back to whatever comes next. */
export function cheer(w: WalkerState): void {
  w.mode = "joy";
  w.timer = 1.3;
}

/** Two walkers passing close stop and say hello, facing each other. */
export function maybeGreet(a: WalkerState, ax: number, b: WalkerState, bx: number, dist: number): boolean {
  if (a.mode !== "walk" || b.mode !== "walk" || a.greetCooldown > 0 || b.greetCooldown > 0 || dist > 70) return false;
  for (const [w, other] of [[a, bx - ax], [b, ax - bx]] as const) {
    w.mode = "greet";
    w.timer = 1.8;
    w.greetCooldown = 14;
    w.facing = other >= 0 ? 1 : -1;
  }
  return true;
}
