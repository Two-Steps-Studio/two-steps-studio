import type { Page, TestInfo } from "@playwright/test";

// proxy.ts allows 600 requests a minute per IP, and the whole suite comes
// from 127.0.0.1: each test gets its own address (CF-Connecting-IP is what
// the proxy reads behind the tunnel) so the last pages don't get a 429.
export async function ownAddress({ page }: { page: Page }, info: TestInfo) {
  await page.setExtraHTTPHeaders({ "CF-Connecting-IP": `10.0.${info.workerIndex % 250}.${(info.repeatEachIndex + hash(info.title)) % 250}` });
}
function hash(text: string) {
  let h = 0;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

/** Signed in as "kenic" (admin) by cookie, without the login form. */
export async function logIn(page: Page) {
  const cookie = await (await fetch("http://127.0.0.1:54329/__e2e/cookie")).text();
  const at = cookie.indexOf("=");
  await page.context().addCookies([{ name: cookie.slice(0, at), value: cookie.slice(at + 1), domain: "127.0.0.1", path: "/" }]);
}
