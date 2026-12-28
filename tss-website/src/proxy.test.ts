import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "./proxy";

/** One request as the browser labels it: "document" is a page opened by a
 *  person, "empty" is a fetch in the background. */
function send(ip: string, path: string, dest: string) {
  return proxy(new NextRequest(`https://twostepsstudio.gg${path}`, { headers: { "cf-connecting-ip": ip, "sec-fetch-dest": dest } }));
}

async function sendMany(count: number, ip: string, path: string, dest: string) {
  for (let i = 0; i < count; i++) await send(ip, path, dest);
}

describe("request limit", () => {
  it("does not count links loaded in the background against page views", async () => {
    await sendMany(1500, "192.0.2.10", "/pl/journal", "empty");
    expect((await send("192.0.2.10", "/pl/journal", "document")).status).toBe(200);
  });

  it("still stops an endless stream of background requests", async () => {
    await sendMany(3000, "192.0.2.11", "/pl/journal", "empty");
    expect((await send("192.0.2.11", "/pl/journal", "empty")).status).toBe(429);
  });

  it("answers a person with a page in their language", async () => {
    await sendMany(600, "192.0.2.12", "/en/journal", "document");
    const res = await send("192.0.2.12", "/en/journal", "document");
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("60");
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(await res.text()).toContain('<html lang="en">');
  });

  it("keeps the API on the lower limit, with a JSON answer", async () => {
    await sendMany(600, "192.0.2.13", "/api/stats", "empty");
    const res = await send("192.0.2.13", "/api/stats", "empty");
    expect(res.status).toBe(429);
    expect(await res.json()).toHaveProperty("error");
  });
});
