import { describe, expect, it } from "vitest";
import { layoutCity, pathLength } from "./city-layout";

const KINDS = ["studio", "games", "records", "films", "dev"] as const;

describe("layoutCity", () => {
  it("is deterministic for a seed", () => {
    expect(layoutCity(KINDS, 3)).toEqual(layoutCity(KINDS, 3));
  });

  it("runs top to bottom, zigzagging between two columns", () => {
    const city = layoutCity(KINDS);
    city.islands.forEach((s, i) => {
      expect(s.x).toBe(i % 2 ? city.islands[1].x : 0);
      if (i) expect(s.y).toBeGreaterThan(city.islands[i - 1].y + 400);
    });
    expect(city.islands[1].x).toBeGreaterThan(0);
  });

  it("joins neighbours by a bridge between their inner street ends", () => {
    const city = layoutCity(KINDS);
    expect(city.bridges).toHaveLength(KINDS.length - 1);
    const inner = (i: number) => (i % 2 ? city.islands[i].street[0] : city.islands[i].street.at(-1));
    city.bridges.forEach((b, i) => {
      expect(b.deck[0]).toEqual(inner(i));
      expect(b.deck.at(-1)).toEqual(inner(i + 1));
      expect(b.deck.at(-1)![1]).toBeGreaterThan(b.deck[0][1] + 400);
    });
  });

  it("keeps islands inside the map box", () => {
    const city = layoutCity(KINDS);
    for (const s of city.islands) {
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.x + s.width).toBeLessThanOrEqual(city.width);
      expect(s.y + s.height).toBeLessThanOrEqual(city.height);
    }
  });

  it("builds one continuous walking route without jumps, ending on the last street", () => {
    const city = layoutCity(KINDS);
    const { route } = city;
    for (let i = 1; i < route.length; i++) {
      expect(pathLength([route[i - 1], route[i]])).toBeLessThan(120);
    }
    expect(route[0]).toEqual(city.islands[0].street[0]);
    const last = city.islands.at(-1)!.street;
    expect([last[0], last.at(-1)]).toContainEqual(route.at(-1));
  });

  it("tags every route point with the island (or bridge share) it stands on", () => {
    const city = layoutCity(KINDS);
    expect(city.routeOwners).toHaveLength(city.route.length);
    expect(city.routeOwners[0]).toBe(0);
    expect(city.routeOwners.at(-1)).toBe(KINDS.length - 1);
    for (let i = 1; i < city.routeOwners.length; i++) {
      expect(Math.abs(city.routeOwners[i] - city.routeOwners[i - 1])).toBeLessThanOrEqual(1);
    }
  });
});
