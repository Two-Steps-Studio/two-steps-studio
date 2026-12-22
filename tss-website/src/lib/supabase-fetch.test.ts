import { describe, expect, it } from "vitest";
import { internalUrl } from "./supabase-fetch";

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
