import { describe, expect, it } from "vitest";
import { presenceWrites } from "./presence-writes";

const MIN = 60_000;
const T0 = 900_000 * 1000; // start of a 15-minute bucket

describe("presenceWrites", () => {
  it("writes far less than one pair of rows a minute, but keeps the session online", () => {
    let sessions = 0;
    let presences = 0;
    let lastSession = T0;
    for (let i = 0; i < 60; i++) {
      const now = T0 + i * MIN;
      const w = presenceWrites("a", null, now);
      if (w.session) {
        expect(now - lastSession).toBeLessThan(5 * MIN);
        lastSession = now;
        sessions++;
      }
      if (w.presence) presences++;
      w.done({ session: w.session, presence: w.presence });
    }
    expect(sessions).toBe(20);
    expect(presences).toBe(4);
  });

  it("tries again after a failed write, and at once after signing in", () => {
    presenceWrites("b", null, T0).done({ session: false, presence: true });
    expect(presenceWrites("b", null, T0 + MIN)).toMatchObject({ session: true, presence: false });
    expect(presenceWrites("b", "u1", T0 + MIN)).toMatchObject({ session: true, presence: true });
  });
});
