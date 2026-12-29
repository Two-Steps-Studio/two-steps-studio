import { afterEach, describe, expect, it, vi } from "vitest";
import { discordInviteWorks } from "./discord-invite";

afterEach(() => vi.unstubAllGlobals());

describe("discordInviteWorks", () => {
  it.each([[200, true], [404, false], [429, true], [500, true]])("HTTP %i -> %s", async (status, works) => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status })));
    expect(await discordInviteWorks()).toBe(works);
  });

  it("sends people to Discord when it can't be asked", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    expect(await discordInviteWorks()).toBe(true);
  });
});
