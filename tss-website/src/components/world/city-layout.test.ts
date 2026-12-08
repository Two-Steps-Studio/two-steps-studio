import { describe, expect, it } from "vitest";
import { layoutCity, pathLength } from "./city-layout";

const KINDS = ["studio", "games", "records", "dev"] as const;

describe("layoutCity", () => {
  it("is deterministic for a seed", () => {
    expect(layoutCity(KINDS, 3)).toEqual(layoutCity(KINDS, 3));
  });

  it("joins every pair of neighbours with a bridge that meets both streets", () => {
    const city = layoutCity(KINDS);
    expect(city.bridges).toHaveLength(KINDS.length - 1);
    city.bridges.forEach((b, i) => {
      expect(b.deck[0]).toEqual(city.islands[i].street.at(-1));
      expect(b.deck.at(-1)).toEqual(city.islands[i + 1].street[0]);
      expect(b.deck[0][0]).toBeLessThan(b.deck.at(-1)![0]);
    });
  });

  it("keeps islands apart and inside the city box", () => {
    const city = layoutCity(KINDS);
    for (let i = 1; i < city.islands.length; i++) {
      expect(city.islands[i].street[0][0]).toBeGreaterThan(city.islands[i - 1].street.at(-1)![0] + 100);
    }
    for (const s of city.islands) {
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.y + s.height).toBeLessThanOrEqual(city.height);
    }
  });

  it("builds one continuous walking route without jumps", () => {
    const { route } = layoutCity(KINDS);
    for (let i = 1; i < route.length; i++) {
      expect(pathLength([route[i - 1], route[i]])).toBeLessThan(120);
    }
  });
});
