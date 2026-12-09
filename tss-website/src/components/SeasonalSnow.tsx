"use client";

import { useEffect, useRef } from "react";

// Winter snow over the whole page: flakes fall on a canvas, settle on the
// top edges of headings, buttons, cards and the menu (not images: the box
// of a transparent picture floats above the art), spills off full edges, pile up at the
// bottom of the window, and the mouse sweeps them aside (fine pointers only).
// One canvas, one requestAnimationFrame loop, no DOM writes per frame; it
// pauses in background tabs. Mounted only in winter and only when the
// "Animacje" / "Efekty pór roku" switches and the OS reduce-motion allow it
// (see SeasonalEffects in Providers).

const SURFACES =
  'h1, h2, h3, button, [data-slot="button"], input, textarea, select, header, nav a, [data-slot="card"], .glass';
const COL = 3; // px per column of settled snow
const SWEEP_RADIUS = 48;

// z is depth (0.3 far .. 1 near): far flakes are smaller, slower, fainter.
type Flake = { x: number; y: number; z: number; r: number; vy: number; phase: number; vx: number; crystal: boolean };
type Surface = { el: Element; left: number; top: number; width: number; cap: number };

const rand = (a: number, b: number) => a + Math.random() * (b - a);

type Letter = { dx: number; dy: number; width: number; cap: number };
const letterCache = new WeakMap<Element, { key: string; letters: Letter[] }>();
let measure: CanvasRenderingContext2D | null = null;

// Where the top of each letter of a heading is, relative to the heading's
// box: the character's layout box plus the glyph's real ascent from
// measureText(). Cached until the heading's text or size changes.
function lettersOf(el: Element, box: DOMRect): Letter[] {
  const key = `${el.textContent}|${Math.round(box.width)}|${Math.round(box.height)}`;
  const hit = letterCache.get(el);
  if (hit?.key === key) return hit.letters;
  measure ??= document.createElement("canvas").getContext("2d");
  const letters: Letter[] = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node && measure; node = walker.nextNode()) {
    const style = getComputedStyle(node.parentElement ?? el);
    measure.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const fs = parseFloat(style.fontSize) || 16;
    const text = node.textContent ?? "";
    for (let i = 0; i < text.length; i++) {
      if (/\s/.test(text[i])) continue;
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const r = range.getBoundingClientRect();
      if (!r.width) continue;
      const m = measure.measureText(text[i]);
      const content = m.fontBoundingBoxAscent + m.fontBoundingBoxDescent;
      const baseline = r.top + (r.height - content) / 2 + m.fontBoundingBoxAscent;
      const inset = r.width * 0.12;
      letters.push({
        dx: r.left - box.left + inset,
        dy: baseline - m.actualBoundingBoxAscent - box.top + fs * 0.04,
        width: r.width - inset * 2,
        cap: Math.max(3, fs * 0.14),
      });
    }
  }
  letterCache.set(el, { key, letters });
  return letters;
}

// Rounded corners have no top edge to hold snow, so piles start where the
// corner ends. Read once per element (getComputedStyle is not free).
const radiusCache = new WeakMap<Element, number>();
function radiusOf(el: Element, height: number): number {
  let r = radiusCache.get(el);
  if (r === undefined) radiusCache.set(el, (r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0));
  return Math.min(r, height / 2);
}

// Snow piles are kept per element; a heading's letters need their own keys
// that live as long as the heading does.
const lineKeys = new WeakMap<Element, Element[]>();
function lineKey(el: Element, i: number): Element {
  let keys = lineKeys.get(el);
  if (!keys) lineKeys.set(el, (keys = []));
  return (keys[i] ??= document.createElement("i"));
}

export default function SeasonalSnow() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let w = 0;
    let h = 0;
    let flakes: Flake[] = [];
    let ground = new Float32Array(0); // drift at the bottom of the window
    const piles = new WeakMap<Element, Float32Array>();
    let surfaces: Surface[] = [];
    let surfacesAt = 0;
    let mouse: { x: number; y: number } | null = null;
    // A gust now and then: wind swells for a few seconds, then dies down.
    let gust = { at: performance.now() + rand(8000, 20000), dir: 1 };

    const fall = (z: number) => 10 + z * 42;
    const spawn = (f: Partial<Flake> = {}): Flake => {
      const z = rand(0.3, 1);
      const crystal = z > 0.85 && Math.random() < 0.3;
      const r = crystal ? rand(3.5, coarse ? 5 : 6.5) : 0.8 + z * (coarse ? 2.1 : 2.8);
      return { x: rand(0, w), y: rand(-h, 0), z, r, vy: fall(z), phase: rand(0, 6.28), vx: 0, crystal, ...f };
    };

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(coarse ? 70 : 200, (w * h) / 7000));
      flakes = Array.from({ length: count }, () => spawn());
      ground = new Float32Array(Math.ceil(w / COL));
      surfacesAt = 0;
    };

    // Rects are read at most every 120 ms (and right after a scroll), never
    // mixed with DOM writes, so this costs no forced layouts.
    const readSurfaces = (now: number) => {
      if (now - surfacesAt < 120) return;
      surfacesAt = now;
      const next: Surface[] = [];
      const add = (key: Element, r: { left: number; right: number; width: number }, top: number, cap: number) => {
        if (r.width < 6 || top < 4 || top > h || r.right < 0 || r.left > w) return;
        next.push({ el: key, left: r.left, top, width: r.width, cap });
      };
      for (const el of document.querySelectorAll(SURFACES)) {
        if (el.closest("[data-no-snow]")) continue;
        if (/^H[123]$/.test(el.tagName)) {
          // Headings: snow sits on top of each letter, not on the box.
          const box = el.getBoundingClientRect();
          if (box.bottom < 0 || box.top > h) continue;
          const letters = lettersOf(el, box);
          letters.forEach((g, i) =>
            add(lineKey(el, i), { left: box.left + g.dx, width: g.width, right: box.left + g.dx + g.width }, box.top + g.dy, g.cap),
          );
          continue;
        }
        const r = el.getBoundingClientRect();
        if (r.height < 8) continue;
        const small = /^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(el.tagName);
        const inset = radiusOf(el, r.height) * 0.7;
        add(el, { left: r.left + inset, right: r.right - inset, width: r.width - inset * 2 }, r.top, small ? 6 : 11);
      }
      surfaces = next;
    };

    const pileOf = (s: Surface) => {
      const cols = Math.ceil(s.width / COL);
      let p = piles.get(s.el);
      if (!p || p.length !== cols) {
        // Start with a soft layer, as if it had been snowing for a while,
        // so a page opened for ten seconds already looks wintry.
        p = new Float32Array(cols);
        let v = 0;
        for (let i = 0; i < cols; i++) {
          v += (rand(-1, 1) - v) * 0.3; // slow lumps
          const ends = Math.min(1, Math.min(i, cols - 1 - i) / 4);
          p[i] = s.cap * Math.max(0.3, 0.7 + v * 0.2) * Math.sqrt(ends);
        }
        piles.set(s.el, p);
      }
      return p;
    };

    const settle = (p: Float32Array, i: number, amount: number, cap: number) => {
      // Spread to neighbours so piles look soft, not like bar charts.
      for (const [d, k] of [[0, 0.5], [-1, 0.25], [1, 0.25]] as const) {
        const j = i + d;
        if (j >= 0 && j < p.length) p[j] = Math.min(cap, p[j] + amount * k);
      }
    };

    const onScroll = () => {
      surfacesAt = 0;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse") mouse = { x: e.clientX, y: e.clientY };
    };
    const onLeave = () => {
      mouse = null;
    };

    const sweep = (p: Float32Array, left: number, top: number) => {
      if (!mouse) return;
      const dy = mouse.y - top;
      if (Math.abs(dy) > SWEEP_RADIUS) return;
      const from = Math.max(0, Math.floor((mouse.x - SWEEP_RADIUS - left) / COL));
      const to = Math.min(p.length - 1, Math.ceil((mouse.x + SWEEP_RADIUS - left) / COL));
      for (let i = from; i <= to; i++) {
        if (p[i] < 0.6) continue;
        const dx = left + i * COL - mouse.x;
        if (dx * dx + dy * dy > SWEEP_RADIUS * SWEEP_RADIUS) continue;
        const removed = p[i] * 0.5;
        p[i] -= removed;
        // Swept snow flies off as a few loose flakes.
        if (Math.random() < removed / 3) {
          const f = flakes[(Math.random() * flakes.length) | 0];
          Object.assign(f, { x: left + i * COL, y: top - p[i] - 2, vx: Math.sign(dx || 1) * rand(40, 90), vy: rand(-30, 10) });
        }
      }
    };

    // Smooth contour through the column tops (quadratic curves through the
    // midpoints), so piles read as soft snow, not a jagged line.
    const drawPile = (fill: Path2D, edge: Path2D, p: Float32Array, left: number, base: number) => {
      let i = 0;
      while (i < p.length) {
        if (p[i] < 0.4) {
          i++;
          continue;
        }
        let j = i;
        while (j < p.length && p[j] >= 0.4) j++;
        const x0 = left + i * COL;
        fill.moveTo(x0, base);
        fill.lineTo(x0, base - p[i] * 0.5);
        edge.moveTo(x0, base - p[i] * 0.5);
        for (let k = i; k < j; k++) {
          const cx = left + k * COL + COL / 2;
          const nx = k + 1 < j ? left + (k + 1) * COL + COL / 2 : left + j * COL;
          const ny = k + 1 < j ? base - p[k + 1] : base - p[k] * 0.5;
          const mx = (cx + nx) / 2;
          const my = (base - p[k] + ny) / 2;
          fill.quadraticCurveTo(cx, base - p[k], mx, my);
          edge.quadraticCurveTo(cx, base - p[k], mx, my);
        }
        fill.lineTo(left + j * COL, base);
        fill.closePath();
        i = j;
      }
    };

    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      readSurfaces(now);
      // Slow wind that turns now and then; near flakes feel it more.
      const t = now / 1000;
      if (now > gust.at + 4000) gust = { at: now + rand(15000, 35000), dir: Math.random() < 0.5 ? -1 : 1 };
      const g = now > gust.at ? Math.sin(((now - gust.at) / 4000) * Math.PI) : 0;
      const wind = Math.sin(t * 0.09) * 16 + Math.sin(t * 0.31 + 1.7) * 7 + g * g * 70 * gust.dir;
      ctx.clearRect(0, 0, w, h);

      for (const f of flakes) {
        const prevY = f.y;
        f.phase += dt;
        f.vx *= 0.96;
        f.vy += (fall(f.z) - f.vy) * dt * 2; // back to terminal speed
        f.x += (Math.sin(f.phase) * 10 * f.z + wind * f.z + f.vx) * dt;
        f.y += f.vy * dt;
        if (mouse) {
          const dx = f.x - mouse.x;
          const dy = f.y - mouse.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < SWEEP_RADIUS * SWEEP_RADIUS && d2 > 1) f.vx += (dx / Math.sqrt(d2)) * 160 * dt;
        }
        if (f.x < -10) f.x = w + 10;
        else if (f.x > w + 10) f.x = -10;
        if (f.vy <= 0) continue;

        let landed = false;
        // Far flakes fall behind the page and only reach the ground.
        for (const s of f.z < 0.5 ? [] : surfaces) {
          if (f.x < s.left || f.x >= s.left + s.width) continue;
          const p = pileOf(s);
          const i = Math.floor((f.x - s.left) / COL);
          const top = s.top - p[i];
          if (prevY <= top && f.y >= top) {
            if (p[i] < s.cap) {
              settle(p, i, Math.min(f.r, 3) * 2.2, s.cap);
              landed = true;
            } else {
              // Full: the snow rolls off the nearer edge and keeps falling.
              const right = f.x - s.left > s.width / 2;
              const end = right ? p.length - 1 : 0;
              Object.assign(f, { x: s.left + (right ? s.width + 1 : -1), y: s.top - p[end] * 0.5, vy: 5, vx: (right ? 1 : -1) * rand(8, 20) });
            }
            break;
          }
        }
        if (!landed && f.y >= h - ground[Math.floor(f.x / COL)] ) {
          const i = Math.floor(f.x / COL);
          if (i >= 0 && i < ground.length) settle(ground, i, Math.min(f.r, 3) * 1.5, coarse ? 12 : 22);
          landed = true;
        }
        if (landed) Object.assign(f, spawn({ y: rand(-40, -4) }));
      }

      // Settled snow: white with a faint blue top edge so it reads on the
      // cream background. Only the top contour is stroked, never the base.
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "rgba(100, 130, 165, 0.4)";
      ctx.lineWidth = 1;
      const fill = new Path2D();
      const edge = new Path2D();
      for (const s of surfaces) {
        const p = pileOf(s);
        sweep(p, s.left, s.top);
        drawPile(fill, edge, p, s.left, s.top);
      }
      sweep(ground, 0, h);
      drawPile(fill, edge, ground, 0, h + 1);
      ctx.fill(fill);
      ctx.stroke(edge);

      // Falling flakes: solid pale blue-grey dots in three depth layers, far
      // ones fainter. Pure white vanished on the cream and white backgrounds,
      // and a white core made them read as rings.
      for (const [lo, hi, alpha] of [[0, 0.55, 0.45], [0.55, 0.8, 0.75], [0.8, 1.01, 1]] as const) {
        const dots = new Path2D();
        for (const f of flakes) {
          if (f.crystal || f.z < lo || f.z >= hi || f.y < -4) continue;
          dots.moveTo(f.x + f.r, f.y);
          dots.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        }
        ctx.globalAlpha = alpha;
        ctx.fillStyle = "#c3d2e2";
        ctx.fill(dots);
      }
      ctx.globalAlpha = 1;

      // A few near flakes are crystals: six arms with side twigs, turning
      // slowly as they fall.
      const crystals = new Path2D();
      for (const f of flakes) {
        if (!f.crystal || f.y < -8) continue;
        for (let a = 0; a < 6; a++) {
          const ang = f.phase * 0.4 + (a * Math.PI) / 3;
          const cx = Math.cos(ang);
          const sy = Math.sin(ang);
          crystals.moveTo(f.x, f.y);
          crystals.lineTo(f.x + cx * f.r, f.y + sy * f.r);
          const bx = f.x + cx * f.r * 0.55;
          const by = f.y + sy * f.r * 0.55;
          for (const side of [-1, 1]) {
            const t2 = ang + side * 0.8;
            crystals.moveTo(bx, by);
            crystals.lineTo(bx + Math.cos(t2) * f.r * 0.35, by + Math.sin(t2) * f.r * 0.35);
          }
        }
      }
      ctx.lineCap = "round";
      ctx.strokeStyle = "#a9bdd2";
      ctx.lineWidth = 2.2;
      ctx.stroke(crystals);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.1;
      ctx.stroke(crystals);

      raf = requestAnimationFrame(frame);
    };

    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    resize();
    raf = requestAnimationFrame(frame);
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[60] h-full w-full" />;
}
