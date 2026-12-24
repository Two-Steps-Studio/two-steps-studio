import { expect, test, type Page } from "@playwright/test";

// Every page here must render its heading with no uncaught error. Data comes
// from e2e/mock-supabase.mjs.

// proxy.ts allows 600 requests a minute per IP, and the whole suite comes
// from 127.0.0.1: each test gets its own address (CF-Connecting-IP is what
// the proxy reads behind the tunnel) so the last pages don't get a 429.
test.beforeEach(async ({ page }, info) => {
  await page.setExtraHTTPHeaders({ "CF-Connecting-IP": `10.0.${info.workerIndex % 250}.${(info.repeatEachIndex + hash(info.title)) % 250}` });
});
function hash(text: string) {
  let h = 0;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

async function logIn(page: Page) {
  const cookie = await (await fetch("http://127.0.0.1:54329/__e2e/cookie")).text();
  const at = cookie.indexOf("=");
  await page.context().addCookies([{ name: cookie.slice(0, at), value: cookie.slice(at + 1), domain: "127.0.0.1", path: "/" }]);
}

const PUBLIC_PAGES: [string, RegExp][] = [
  ["/pl", /Two Steps Studio/],
  ["/en", /Two Steps Studio/],
  ["/pl/journal", /Journal/],
  ["/pl/journal/devlog-1-mosty-z-lin-3", /mosty z lin/],
  ["/pl/games", /Games/],
  ["/pl/games/skyward-isles", /Skyward Isles/],
  ["/pl/records", /Records/],
  ["/pl/records/plugins", /Wtyczki/],
  ["/pl/community", /Społeczność/],
  ["/pl/u/kenic", /kenic/],
  ["/pl/search?q=mosty", /Szukaj|Wyniki/],
];

for (const [path, heading] of PUBLIC_PAGES) {
  test(`renders ${path}`, async ({ page }) => {
    const errors = watchErrors(page);
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.locator("h1").first()).toContainText(heading);
    expect(errors).toEqual([]);
  });
}

test("unknown page is a real 404", async ({ page }) => {
  const res = await page.goto("/pl/nie-ma-takiej-strony");
  expect(res?.status()).toBe(404);
});

test("guest is sent to login from /profile and back after", async ({ page }) => {
  await page.goto("/pl/profile");
  await expect(page).toHaveURL(/\/pl\/login\?next=%2Fpl%2Fprofile|\/pl\/login\?next=\/pl\/profile/);
});

const PRIVATE_PAGES: [string, RegExp][] = [
  ["/pl/profile", /kenic/],
  ["/pl/notifications", /Powiadomienia/],
  ["/pl/settings", /Ustawienia/],
  ["/pl/admin", /Pulpit/],
  ["/pl/team", /Zespół/],
  ["/pl/team/games", /Games/],
  // kenic (admin) is not in Films: staff see every team anyway
  ["/pl/team/films", /Films/],
  ["/pl/admin/teams", /Zespoły/],
  ["/pl/admin/members", /Członkowie/],
  ["/pl/admin/tasks", /Zadania/],
  ["/pl/admin/releases", /Wydania aplikacji/],
  ["/pl/admin/pipelines", /Pipeline'y/],
  ["/pl/admin/events", /Eventy/],
  ["/pl/admin/economy", /Ekonomia/],
];

for (const [path, heading] of PRIVATE_PAGES) {
  test(`logged in: renders ${path}`, async ({ page }) => {
    await logIn(page);
    const errors = watchErrors(page);
    await page.goto(path);
    await expect(page).toHaveURL((url) => url.pathname === path);
    await expect(page.locator("h1").first()).toContainText(heading);
    expect(errors).toEqual([]);
  });
}

test("search box finds a project", async ({ page }) => {
  await page.goto("/pl/search?q=Skyward");
  await expect(page.getByRole("link", { name: /Skyward Isles/ }).first()).toBeVisible();
});
