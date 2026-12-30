import type { City } from "./city-layout";
import { FACE, faceViewBox } from "./WalkerArt";
import { cheer, makeTrack, maybeGreet, newWalker, sampleTrack, stepWalker, type Track, type WalkerState } from "./walker-sim";

// Brings the server-drawn city map to life in the browser: islands float
// (each on its own beat, a little higher under the cursor) with their
// bridges and walkers riding along, and walkers stop to work, greet each
// other, look at a cursor that comes close and hop when clicked. One
// requestAnimationFrame loop for the whole map, only while it is on screen and
// the page is not being scrolled (redrawing the big islands made that stutter).
// Under reduced motion or with "Animacje" off nothing moves: walkers only
// change face when the cursor is near.

/** Fired (bubbling) by a walker that mounts after the map started. */
export const CITY_WALKER_ADDED = "city:walker-added";

const BOB = 7; // how far an island floats up and down, map units
const LIFT = 18; // extra lift of the island under the cursor
const MAX_PUFFS = 24;
const PAINT = ["#1bbdbd", "#dc3545", "#ad83f8", "#ffcb2f", "#3f9d4a"];

type Pose = { face: number; hop: number; rot: number; sy: number };

/** What each department's sprite does at a work stop: pose over time and what floats up. */
const WORK: Record<string, { pose: (t: number) => Pose; puff: string[]; color: string | null; every: number }> = {
  // painting: the brush arm sways
  studio: { pose: (t) => ({ face: FACE.bliss, hop: 0, rot: 6 * Math.sin(t * 9), sy: 1 }), puff: ["●"], color: null, every: 0.45 },
  // playing: jumps on every win
  games: { pose: (t) => ({ face: FACE.happy, hop: -16 * Math.abs(Math.sin(t * 7)), rot: 0, sy: 1 }), puff: ["✦", "+"], color: "#dc3545", every: 0.6 },
  // listening: dances to the beat
  records: { pose: (t) => ({ face: FACE.bliss, hop: -5 * Math.abs(Math.sin(t * 6)), rot: 9 * Math.sin(t * 3), sy: 1 }), puff: ["♪", "♫"], color: "#ad83f8", every: 0.55 },
  // coding: quick small typing taps
  dev: { pose: (t) => ({ face: FACE.happy, hop: -2 * Math.abs(Math.sin(t * 22)), rot: 0, sy: 1 }), puff: ["</>", "{ }", ";"], color: "#e0a800", every: 0.8 },
  // acting: a surprised scene, then a bow
  films: { pose: (t) => ({ face: Math.sin(t * 1.6) > 0 ? FACE.surprised : FACE.happy, hop: 0, rot: 12 * Math.max(0, Math.sin(t * 1.6)), sy: 1 }), puff: ["★"], color: "#3f9d4a", every: 0.9 },
  // napping
  plain: { pose: (t) => ({ face: FACE.bliss, hop: 0, rot: 0, sy: 1 + 0.04 * Math.sin(t * 2.5) }), puff: ["z", "Z"], color: "#6b6b8a", every: 1.1 },
};

interface Live {
  el: SVGGElement;
  body: SVGGElement;
  step: SVGGElement | null;
  face: SVGSVGElement | null;
  look: string;
  track: Track;
  s: WalkerState;
  t: number; // seconds in the current mode
  puffAt: number;
  shown: { face: number; stepping: boolean };
  x: number;
  y: number;
}

export function startCityLife(svg: SVGSVGElement, city: City, still: () => boolean) {
  const size = 100 * city.spriteScale;
  const tracks = new Map<string, Track>([["route", makeTrack(city.route, city.routeOwners)]]);
  city.islands.forEach((s, i) => tracks.set(String(i), makeTrack(s.street, s.street.map(() => i))));
  const islandEls = city.islands.map((_, i) => svg.querySelector<SVGGElement>(`[data-island="${i}"]`));
  const bridgeEls = city.bridges.map((_, i) => svg.querySelector<SVGGElement>(`[data-bridge="${i}"]`));
  const puffs = svg.querySelector<SVGGElement>("[data-puffs]");
  const dy = city.islands.map(() => 0);
  const lift = city.islands.map(() => 0);
  const walkers: Live[] = [];
  let pointer: { x: number; y: number } | null = null;
  let hovered = -1;
  let clock = 0;
  let last = 0;
  let raf = 0;
  let visible = true;
  let scrolling: ReturnType<typeof setTimeout> | undefined;

  function sync() {
    svg.querySelectorAll<SVGGElement>("[data-walker]").forEach((el) => {
      if (walkers.some((w) => w.el === el)) return;
      const track = tracks.get(el.dataset.track ?? "");
      const body = el.querySelector<SVGGElement>("[data-body]");
      if (!track || !body) return;
      const s = newWalker(track, Number(el.dataset.offset) || 0, Math.random);
      const p = sampleTrack(track, s.d);
      walkers.push({
        el, body, track, s, x: p.x, y: p.y, t: 0, puffAt: 0,
        step: el.querySelector("[data-step]"),
        face: el.querySelector("svg[data-face]"),
        look: el.dataset.look ?? "plain",
        shown: { face: FACE.happy, stepping: true },
      });
    });
  }

  // Island float at owner share k (i + t on a bridge).
  const floatAt = (k: number) => {
    const i = Math.min(Math.floor(k), dy.length - 1);
    const f = k - i;
    return f ? dy[i] + (dy[i + 1] - dy[i]) * f : dy[i];
  };

  function puff(w: Live, glyph: string, color: string) {
    if (!puffs || puffs.childElementCount >= MAX_PUFFS) return;
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    g.setAttribute("transform", `translate(${(w.x + (Math.random() - 0.5) * size * 0.5).toFixed(1)} ${(w.y - size * 0.85 + floatAt(ownerOf(w))).toFixed(1)})`);
    const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
    text.textContent = glyph;
    text.setAttribute("class", "city-puff");
    text.setAttribute("fill", color);
    text.setAttribute("font-size", String(Math.round(52 * city.spriteScale)));
    text.style.setProperty("--dx", `${Math.round((Math.random() - 0.5) * 60)}px`);
    text.addEventListener("animationend", () => g.remove());
    g.append(text);
    puffs.append(g);
  }

  const ownerOf = (w: Live) => sampleTrack(w.track, w.s.d).owner;

  function poseOf(w: Live): Pose {
    const { mode } = w.s;
    if (mode === "work") return (WORK[w.look] ?? WORK.plain).pose(w.t);
    if (mode === "notice") return { face: w.t < 0.6 ? FACE.surprised : FACE.happy, hop: w.t < 0.25 ? -10 : 0, rot: w.t > 0.6 ? 5 * Math.sin(w.t * 8) : 0, sy: 1 };
    if (mode === "joy") return { face: FACE.bliss, hop: -34 * Math.abs(Math.sin(w.t * 5)), rot: 0, sy: 1 };
    if (mode === "greet") return { face: FACE.happy, hop: w.t < 0.3 ? -8 : 0, rot: w.t > 0.3 && w.t < 1.2 ? 7 * Math.sin(w.t * 10) : 0, sy: 1 };
    return { face: FACE.happy, hop: 0, rot: 0, sy: 1 };
  }

  function draw(w: Live, pose: Pose, stepping: boolean) {
    const k = ownerOf(w);
    w.el.setAttribute("transform", `translate(${w.x.toFixed(1)} ${(w.y + floatAt(k)).toFixed(1)})`);
    w.body.setAttribute("transform", `translate(0 ${pose.hop.toFixed(1)}) rotate(${pose.rot.toFixed(1)}) scale(${w.s.facing} ${pose.sy.toFixed(3)})`);
    if (w.face && pose.face !== w.shown.face) w.face.setAttribute("viewBox", faceViewBox(pose.face));
    if (w.step && stepping !== w.shown.stepping) w.step.classList.toggle("city-walker", stepping);
    w.shown = { face: pose.face, stepping };
  }

  // Cursor in map units, relative to a walker standing at its floated spot.
  function cursorFrom(w: Live) {
    if (!pointer) return null;
    return { dx: pointer.x - w.x, dy: pointer.y - (w.y + floatAt(ownerOf(w))) };
  }
  const isNear = (c: { dx: number; dy: number } | null) => !!c && Math.hypot(c.dx, c.dy + 0.45 * size) < 1.5 * size;
  const isOn = (c: { dx: number; dy: number } | null) => !!c && Math.abs(c.dx) < 0.4 * size && c.dy < 0.05 * size && c.dy > -0.95 * size;

  function frame(now: number) {
    const dt = Math.min((now - (last || now)) / 1000, 0.1);
    last = now;
    clock += dt;
    city.islands.forEach((_, i) => {
      lift[i] += ((hovered === i ? -LIFT : 0) - lift[i]) * Math.min(1, dt * 6);
      dy[i] = BOB * Math.sin((clock * 2 * Math.PI) / (7 + i * 0.7) + i * 1.9) + lift[i];
      islandEls[i]?.setAttribute("transform", `translate(0 ${dy[i].toFixed(2)})`);
    });
    // A bridge shears so each end stays on its own island's rim.
    city.bridges.forEach((b, i) => {
      const [xa, xb] = [b.deck[0][0], b.deck[b.deck.length - 1][0]];
      const k = (dy[i + 1] - dy[i]) / (xb - xa || 1);
      bridgeEls[i]?.setAttribute("transform", `matrix(1 ${k.toFixed(5)} 0 1 0 ${(dy[i] - k * xa).toFixed(2)})`);
    });

    for (const w of walkers) {
      const c = cursorFrom(w);
      const before = w.s.mode;
      stepWalker(w.s, w.track, dt, { near: isNear(c), cursorDx: c?.dx ?? 0, rand: Math.random });
      w.t = w.s.mode === before ? w.t + dt : 0;
      const p = sampleTrack(w.track, w.s.d);
      [w.x, w.y] = [p.x, p.y];
    }
    for (let i = 0; i < walkers.length; i++) {
      for (let j = i + 1; j < walkers.length; j++) {
        const [a, b] = [walkers[i], walkers[j]];
        if (maybeGreet(a.s, a.x, b.s, b.x, Math.hypot(a.x - b.x, a.y - b.y))) a.t = b.t = 0;
      }
    }
    for (const w of walkers) {
      const work = WORK[w.look] ?? WORK.plain;
      if (w.s.mode === "work" && w.t - w.puffAt > work.every) {
        w.puffAt = w.t;
        puff(w, work.puff[Math.floor(Math.random() * work.puff.length)], work.color ?? PAINT[Math.floor(Math.random() * PAINT.length)]);
      } else if (w.s.mode !== "work") w.puffAt = 0;
      draw(w, poseOf(w), w.s.mode === "walk");
    }
    raf = requestAnimationFrame(frame);
  }

  // Reduced motion: no loop, faces only.
  function drawStill() {
    for (const w of walkers) {
      const c = cursorFrom(w);
      const face = isOn(c) && w.shown.face === FACE.bliss ? FACE.bliss : isNear(c) ? FACE.surprised : FACE.happy;
      draw(w, { face, hop: 0, rot: 0, sy: 1 }, false);
    }
  }

  function start() {
    const paused = !visible || scrolling !== undefined;
    svg.toggleAttribute("data-paused", paused); // the CSS animations, too
    if (paused || still()) {
      cancelAnimationFrame(raf);
      raf = 0;
      if (still()) drawStill();
    } else if (!raf) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  }

  function toMap(e: PointerEvent | MouseEvent) {
    const m = svg.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  }
  const onMove = (e: PointerEvent) => {
    pointer = toMap(e);
    const island = (e.target as Element | null)?.closest?.("[data-island]");
    hovered = island ? Number(island.getAttribute("data-island")) : -1;
    if (still()) drawStill();
  };
  const onLeave = () => {
    pointer = null;
    hovered = -1;
    if (still()) drawStill();
  };
  // A click on a sprite cheers it up instead of opening the island under it.
  const onClick = (e: MouseEvent) => {
    pointer = toMap(e);
    const hit = walkers.find((w) => isOn(cursorFrom(w)));
    if (!hit) return;
    e.preventDefault();
    e.stopPropagation();
    if (still()) {
      draw(hit, { face: FACE.bliss, hop: 0, rot: 0, sy: 1 }, false);
      return;
    }
    cheer(hit.s);
    hit.t = 0;
    for (let i = 0; i < 3; i++) puff(hit, "♥", "#e5487a");
  };

  const onScroll = () => {
    const began = scrolling === undefined;
    clearTimeout(scrolling);
    scrolling = setTimeout(() => {
      scrolling = undefined;
      start();
    }, 150);
    if (!began) return;
    onLeave(); // the map moved away from under the cursor
    start();
  };

  const seen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    start();
  });
  sync();
  seen.observe(svg);
  svg.addEventListener("pointermove", onMove);
  svg.addEventListener("pointerleave", onLeave);
  svg.addEventListener("click", onClick, true);
  window.addEventListener("scroll", onScroll, { passive: true });
  start();

  return {
    /** Picks up walkers added after the start (the visitor's own sprite). */
    sync,
    /** Re-reads the motion preference. */
    restart: start,
    stop() {
      cancelAnimationFrame(raf);
      clearTimeout(scrolling);
      window.removeEventListener("scroll", onScroll);
      seen.disconnect();
      svg.removeEventListener("pointermove", onMove);
      svg.removeEventListener("pointerleave", onLeave);
      svg.removeEventListener("click", onClick, true);
    },
  };
}
