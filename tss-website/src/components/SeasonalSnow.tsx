"use client";

import { useEffect, useRef } from "react";

// Winter snow over the whole page: snowflakes fall on a canvas and the mouse
// pushes them aside (fine pointers only). Only with the "Śnieg osiada na
// stronie" switch (off by default, kenic 2026-12-09) do they also settle on
// the top edges of headings, buttons, cards and the menu (not images: the
// box of a transparent picture floats above the art), spill off full edges
// and pile up at the bottom of the window, where the mouse sweeps them.
// One canvas, one requestAnimationFrame loop, no DOM writes per frame; it
// pauses in background tabs. Mounted only in winter and only when the
// "Animacje" / "Efekty pór roku" switches and the OS reduce-motion allow it
// (see SeasonalEffects in Providers).

const SURFACES =
  'h1, h2, h3, button, [data-slot="button"], input, textarea, select, header, nav a, [data-slot="card"], .glass';
const COL = 3; // px per column of settled snow
const SWEEP_RADIUS = 48;
// Falling snow is slow, so 30 pictures a second are enough; a full-screen one
// at the screen's own rate (up to 144+) took its time from scrolling. Settled
// snow has to keep up with the page it lies on.
const FRAME_MS = 1000 / 30;

// z is depth (0.3 far .. 1 near): far flakes are smaller, slower, fainter.
// A few "near" flakes pass right in front of the viewer: big, faint and
// fast, and they never land. r is the drawn radius; spin is how fast the
// flake turns.
type Flake = { x: number; y: number; z: number; r: number; vy: number; phase: number; vx: number; spin: number; near: boolean };
type Surface = { el: Element; left: number; top: number; width: number; cap: number; radius: number };

const rand = (a: number, b: number) => a + Math.random() * (b - a);

const SPRITE = 64; // px of the pre-drawn snowflake

// A six-armed snowflake with two pairs of side twigs per arm, drawn once
// and stamped for every flake. On the light theme it is a blue-grey line
// with a white middle, like the site's line art, so it shows on cream,
// white and coloured cards; on the dark theme it is plain white.
function paintFlake(sprite: HTMLCanvasElement, dark: boolean) {
  const sc = sprite.getContext("2d");
  if (!sc) return;
  const c = SPRITE / 2;
  const arm = c * 0.82;
  const path = new Path2D();
  for (let a = 0; a < 6; a++) {
    const ang = (a * Math.PI) / 3;
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    path.moveTo(c, c);
    path.lineTo(c + ux * arm, c + uy * arm);
    for (const [at, len] of [[0.4, 0.3], [0.68, 0.22]] as const) {
      const bx = c + ux * arm * at;
      const by = c + uy * arm * at;
      for (const side of [-1, 1]) {
        const t = ang + side * 0.85;
        path.moveTo(bx, by);
        path.lineTo(bx + Math.cos(t) * arm * len, by + Math.sin(t) * arm * len);
      }
    }
  }
  sc.clearRect(0, 0, SPRITE, SPRITE);
  sc.lineCap = "round";
  sc.lineJoin = "round";
  if (dark) {
    sc.strokeStyle = "#f2f6fc";
    sc.lineWidth = SPRITE * 0.085;
    sc.stroke(path);
    return;
  }
  sc.strokeStyle = "#7f97b8";
  sc.lineWidth = SPRITE * 0.13;
  sc.stroke(path);
  sc.strokeStyle = "#ffffff";
  sc.lineWidth = SPRITE * 0.05;
  sc.stroke(path);
}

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

// Snow rests on rounded corners: its bed follows the curve down, and less
// of it stays where the corner gets steep. Radius is read once per element
// (getComputedStyle is not free).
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

export default function SeasonalSnow({ settle }: { settle: boolean }) {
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

    // How much snow a flake adds when it lands (not its drawn size).
    const mass = (f: Flake) => 0.9 + f.z * 2.4;
    const fall = (f: Flake) => (f.near ? 85 : 14 + f.z * 46);
    const spawn = (f: Partial<Flake> = {}): Flake => {
      const near = Math.random() < 0.02;
      const z = near ? 1 : 0.15 + Math.pow(Math.random(), 1.6) * 0.85;
      // Below ~3 px radius the arms blur into a dot.
      const r = near ? rand(10, 15) : (coarse ? 3 : 3.2) + z * 4.5;
      const flake = { x: rand(0, w), y: rand(-h, 0), z, r, vy: 0, phase: rand(0, 6.28), vx: 0, spin: rand(-0.6, 0.6), near, ...f };
      flake.vy = fall(flake);
      return flake;
    };

    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = SPRITE;
    let spriteDark: boolean | null = null;
    const syncTheme = () => {
      const dark = document.documentElement.classList.contains("dark");
      if (dark !== spriteDark) paintFlake(sprite, (spriteDark = dark));
    };

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(coarse ? 90 : 220, (w * h) / 6000));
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
      syncTheme();
      if (!settle) return; // surfaces stay empty
      const add = (key: Element, r: { left: number; right: number; width: number }, top: number, cap: number, radius = 0) => {
        if (r.width < 6 || top < 4 || top > h || r.right < 0 || r.left > w) return;
        next.push({ el: key, left: r.left, top, width: r.width, cap, radius });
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
        add(el, r, r.top, small ? 6 : 11, radiusOf(el, r.height));
      }
      surfaces = next;
    };

    // How far the surface drops below its top at each column (0 on the flat
    // part, down the curve on a rounded corner), and how much snow each
    // column can hold there.
    const beds = new WeakMap<Element, { key: string; bed: Float32Array; caps: Float32Array }>();
    const bedOf = (s: Surface) => {
      const cols = Math.ceil(s.width / COL);
      const key = `${cols}|${s.radius}|${s.cap}`;
      let b = beds.get(s.el);
      if (b?.key !== key) {
        const bed = new Float32Array(cols);
        const caps = new Float32Array(cols);
        const r = s.radius;
        for (let i = 0; i < cols; i++) {
          const d = Math.min((i + 0.5) * COL, s.width - (i + 0.5) * COL);
          const u = r > 0 && d < r ? (r - d) / r : 0;
          bed[i] = r * (1 - Math.sqrt(1 - u * u));
          caps[i] = s.cap * Math.max(0, 1 - u * u * 1.7); // none where it gets steep
        }
        b = { key, bed, caps };
        beds.set(s.el, b);
      }
      return b;
    };

    const pileOf = (s: Surface) => {
      const cols = Math.ceil(s.width / COL);
      let p = piles.get(s.el);
      if (!p || p.length !== cols) {
        const { caps } = bedOf(s);
        // Start with a soft layer, as if it had been snowing for a while,
        // so a page opened for ten seconds already looks wintry.
        p = new Float32Array(cols);
        let v = 0;
        for (let i = 0; i < cols; i++) {
          v += (rand(-1, 1) - v) * 0.3; // slow lumps
          const ends = s.radius > 0 ? 1 : Math.sqrt(Math.min(1, Math.min(i, cols - 1 - i) / 4));
          p[i] = caps[i] * Math.max(0.3, 0.7 + v * 0.2) * ends;
        }
        piles.set(s.el, p);
      }
      return p;
    };

    const deposit = (p: Float32Array, i: number, amount: number, cap: number) => {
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
    const drawPile = (fill: Path2D, p: Float32Array, left: number, base: number, bed?: Float32Array) => {
      const at = (k: number) => base + (bed ? bed[Math.min(k, p.length - 1)] : 0);
      let i = 0;
      while (i < p.length) {
        if (p[i] < 0.4) {
          i++;
          continue;
        }
        let j = i;
        while (j < p.length && p[j] >= 0.4) j++;
        const x0 = left + i * COL;
        fill.moveTo(x0, at(i));
        fill.lineTo(x0, at(i) - p[i] * 0.5);
        for (let k = i; k < j; k++) {
          const cx = left + k * COL + COL / 2;
          const nx = k + 1 < j ? left + (k + 1) * COL + COL / 2 : left + j * COL;
          const ny = k + 1 < j ? at(k + 1) - p[k + 1] : at(k) - p[k] * 0.5;
          const mx = (cx + nx) / 2;
          const my = (at(k) - p[k] + ny) / 2;
          fill.quadraticCurveTo(cx, at(k) - p[k], mx, my);
        }
        // Back along the bed, so the underside hugs the corner's curve.
        for (let k = j - 1; k >= i; k--) fill.lineTo(left + k * COL + COL / 2, at(k));
        fill.lineTo(x0, at(i));
        fill.closePath();
        i = j;
      }
    };

    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!settle && now - last < FRAME_MS - 2) return;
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
        f.vy += (fall(f) - f.vy) * dt * 2; // back to terminal speed
        f.x += (Math.sin(f.phase) * (f.near ? 16 : 4 + f.z * 9) + wind * (0.35 + 0.65 * f.z) + f.vx) * dt;
        f.y += f.vy * dt;
        if (mouse) {
          const dx = f.x - mouse.x;
          const dy = f.y - mouse.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < SWEEP_RADIUS * SWEEP_RADIUS && d2 > 1) f.vx += (dx / Math.sqrt(d2)) * 160 * dt;
        }
        if (f.x < -10) f.x = w + 10;
        else if (f.x > w + 10) f.x = -10;
        if (f.near) {
          if (f.y > h + 20) Object.assign(f, spawn({ y: rand(-40, -10) }));
          continue;
        }
        if (!settle) {
          if (f.y > h + f.r) Object.assign(f, spawn({ y: rand(-40, -f.r) }));
          continue;
        }
        if (f.vy <= 0) continue;

        let landed = false;
        // Far flakes fall behind the page and only reach the ground.
        for (const s of f.z < 0.5 ? [] : surfaces) {
          if (f.x < s.left || f.x >= s.left + s.width) continue;
          const p = pileOf(s);
          const { bed, caps } = bedOf(s);
          const i = Math.floor((f.x - s.left) / COL);
          const top = s.top + bed[i] - p[i];
          if (prevY <= top && f.y >= top) {
            if (p[i] < caps[i]) {
              deposit(p, i, mass(f) * 2.2, caps[i]);
              landed = true;
            } else {
              // Full: the snow rolls off the nearer edge and keeps falling.
              const right = f.x - s.left > s.width / 2;
              const end = right ? p.length - 1 : 0;
              Object.assign(f, { x: s.left + (right ? s.width + 1 : -1), y: s.top + bed[end] - p[end] * 0.5, vy: 5, vx: (right ? 1 : -1) * rand(8, 20) });
            }
            break;
          }
        }
        if (!landed && f.y >= h - ground[Math.floor(f.x / COL)] ) {
          const i = Math.floor(f.x / COL);
          if (i >= 0 && i < ground.length) deposit(ground, i, mass(f) * 1.5, coarse ? 12 : 22);
          landed = true;
        }
        if (landed) Object.assign(f, spawn({ y: rand(-40, -4) }));
      }

      // Settled snow: no outline. Each pile is shaded top to bottom, bright
      // where light hits it and blue-grey underneath, so it reads as a soft
      // heap resting on the edge, on cream and on dark backgrounds alike.
      const shade = (top: number, base: number) => {
        const g = ctx.createLinearGradient(0, top, 0, base);
        g.addColorStop(0, "#fbfcfe");
        g.addColorStop(0.55, "#eaf0f7");
        g.addColorStop(1, "#bccadd");
        return g;
      };
      for (const s of surfaces) {
        const p = pileOf(s);
        const { bed } = bedOf(s);
        sweep(p, s.left, s.top);
        const path = new Path2D();
        drawPile(path, p, s.left, s.top, bed);
        ctx.fillStyle = shade(s.top - s.cap, s.top + Math.min(s.radius, s.cap));
        ctx.fill(path);
      }
      if (settle) {
        sweep(ground, 0, h);
        const drift = new Path2D();
        drawPile(drift, ground, 0, h + 1);
        ctx.fillStyle = shade(h - (coarse ? 12 : 22), h);
        ctx.fill(drift);
      }

      // Snowflakes turn slowly as they fall; far ones are fainter.
      for (const f of flakes) {
        if (f.y < -20) continue;
        const a = f.phase * f.spin;
        const cos = Math.cos(a) * dpr;
        const sin = Math.sin(a) * dpr;
        ctx.setTransform(cos, sin, -sin, cos, f.x * dpr, f.y * dpr);
        ctx.globalAlpha = f.near ? 0.35 : 0.45 + f.z * 0.55;
        ctx.drawImage(sprite, -f.r, -f.r, f.r * 2, f.r * 2);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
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
  }, [settle]);

  // Falling flakes pass behind the header and the menu (z-40/50), where they
  // looked like dirt on small text. Settled snow lies on them, so it is on top.
  return <canvas ref={ref} aria-hidden className={`pointer-events-none fixed inset-0 h-full w-full ${settle ? "z-[60]" : "z-30"}`} />;
}
