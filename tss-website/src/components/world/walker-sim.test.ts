import { describe, expect, it } from "vitest";
import { cheer, makeTrack, maybeGreet, newWalker, sampleTrack, stepWalker, type Track } from "./walker-sim";

// A street on island 0, a bridge to island 1, a street on island 1.
const track: Track = makeTrack(
  [[0, 0], [100, 0], [150, 50], [250, 50]],
  [0, 0, 1, 1],
);
const rand = () => 0.5;
const away = { near: false, cursorDx: 0, rand };

describe("walker track", () => {
  it("measures and samples the polyline", () => {
    expect(track.length).toBeCloseTo(200 + Math.hypot(50, 50));
    const mid = sampleTrack(track, 50);
    expect([mid.x, mid.y, mid.owner]).toEqual([50, 0, 0]);
    const bridge = sampleTrack(track, 100 + Math.hypot(50, 50) / 2);
    expect(bridge.owner).toBeCloseTo(0.5);
    expect(bridge.y).toBeCloseTo(25);
  });
});

describe("stepWalker", () => {
  it("walks to the end and turns back, facing where it goes", () => {
    const w = newWalker(track, 0.95, rand);
    w.nextStop = 1e9;
    for (let i = 0; i < 20; i++) stepWalker(w, track, 0.1, away);
    expect(w.dir).toBe(-1);
    expect(w.facing).toBe(-1);
    expect(w.d).toBeLessThan(track.length);
  });

  it("stops to work only on an island, then walks on", () => {
    const w = newWalker(track, 0, rand);
    w.d = 110; // on the bridge
    w.nextStop = 0;
    stepWalker(w, track, 0.01, away);
    expect(w.mode).toBe("walk");
    w.d = 50;
    stepWalker(w, track, 0.01, away);
    expect(w.mode).toBe("work");
    const at = w.d;
    for (let i = 0; i < 30; i++) stepWalker(w, track, 0.1, away);
    expect(w.d).toBe(at);
    for (let i = 0; i < 50; i++) stepWalker(w, track, 0.1, away);
    expect(w.mode).toBe("walk");
    expect(w.d).not.toBe(at);
  });

  it("stops and looks at a nearby cursor, then goes on after it leaves", () => {
    const w = newWalker(track, 0.2, rand);
    const at = w.d;
    stepWalker(w, track, 0.1, { near: true, cursorDx: -30, rand });
    expect(w.mode).toBe("notice");
    expect(w.facing).toBe(-1);
    expect(w.d).toBe(at);
    stepWalker(w, track, 0.5, away);
    expect(w.mode).toBe("notice");
    stepWalker(w, track, 0.5, away);
    expect(w.mode).toBe("walk");
  });

  it("finishes a cheer even with the cursor on it", () => {
    const w = newWalker(track, 0.2, rand);
    cheer(w);
    stepWalker(w, track, 0.5, { near: true, cursorDx: 0, rand });
    expect(w.mode).toBe("joy");
  });

  it("greets a walker close by once, facing each other", () => {
    const a = newWalker(track, 0.1, rand);
    const b = newWalker(track, 0.15, rand);
    expect(maybeGreet(a, 10, b, 40, 30)).toBe(true);
    expect([a.mode, a.facing, b.facing]).toEqual(["greet", 1, -1]);
    a.mode = b.mode = "walk";
    expect(maybeGreet(a, 10, b, 40, 30)).toBe(false);
  });
});
