import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { internalUrl } from "./supabase-fetch";

const REST = "https://x.supabase.co/rest/v1/news";

describe("supabaseFetch", () => {
  let supabaseFetch: typeof fetch;
  let PAUSE_MS: number;
  const network = vi.fn<typeof fetch>();

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    vi.stubGlobal("fetch", network);
    network.mockReset();
    ({ supabaseFetch, PAUSE_MS } = await import("./supabase-fetch"));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const failTimes = async (n: number) => {
    network.mockRejectedValue(new Error("no answer"));
    for (let i = 0; i < n; i++) await supabaseFetch(REST).catch(() => {});
  };

  it("stops asking after three failures in a row, then tries again", async () => {
    await failTimes(3);
    await expect(supabaseFetch(REST)).rejects.toThrow("read skipped");
    expect(network).toHaveBeenCalledTimes(3);

    vi.advanceTimersByTime(PAUSE_MS);
    network.mockResolvedValue(new Response("[]"));
    expect((await supabaseFetch(REST)).status).toBe(200);
  });

  it("keeps sending writes, auth and storage during the pause", async () => {
    await failTimes(3);
    network.mockImplementation(async () => new Response("{}"));
    await supabaseFetch("https://x.supabase.co/auth/v1/user");
    await supabaseFetch("https://x.supabase.co/storage/v1/object/a");
    await supabaseFetch(REST, { method: "POST" });
    expect(network).toHaveBeenCalledTimes(6);
  });

  it("an answer in between resets the count, a gateway error does not", async () => {
    await failTimes(2);
    network.mockResolvedValueOnce(new Response("[]"));
    await supabaseFetch(REST);
    await failTimes(2);
    network.mockResolvedValueOnce(new Response("", { status: 522 }));
    await supabaseFetch(REST);
    await expect(supabaseFetch(REST)).rejects.toThrow("read skipped");
  });
});

const PUBLIC = "https://api.example.com";
const INTERNAL = "http://192.168.1.10:8100/";

describe("internalUrl", () => {
  it("sends calls to our Supabase over the local address, path and query kept", () => {
    expect(internalUrl(`${PUBLIC}/rest/v1/games?select=id`, PUBLIC, INTERNAL)).toBe("http://192.168.1.10:8100/rest/v1/games?select=id");
  });

  it("leaves other hosts alone, look-alikes included", () => {
    for (const url of ["https://api.example.com.evil.com/rest/v1/", "https://discord.com/api"]) {
      expect(internalUrl(url, PUBLIC, INTERNAL)).toBe(url);
    }
  });

  it("changes nothing when no local address is set", () => {
    expect(internalUrl(`${PUBLIC}/auth/v1/user`, PUBLIC, undefined)).toBe(`${PUBLIC}/auth/v1/user`);
  });
});
