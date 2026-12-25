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

// The form copies the profile when it mounts: shown over a failed or
// unfinished load it would save blank fields over the real nick and avatar.
test("a profile that fails to load shows retry, never an empty form", async ({ page }) => {
  await logIn(page);
  let down = true;
  await page.route("**/rest/v1/profiles*", (route) =>
    down && route.request().method() === "GET"
      ? route.fulfill({ status: 503, headers: { "access-control-allow-origin": "*" }, body: '{"message":"down"}' })
      : route.continue(),
  );

  await page.goto("/pl/profile");
  await expect(page.getByText("Nie udało się wczytać profilu")).toBeVisible();
  await expect(page.locator("#username")).toHaveCount(0);

  down = false;
  await page.getByRole("button", { name: "Spróbuj ponownie" }).click();
  await expect(page.locator("#username")).not.toHaveValue("");
});

test("the footer ends above the phone's bottom navigation", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the bottom navigation is phone-only");
  await page.goto("/pl/contact");
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  const footer = await page.locator("footer p").last().boundingBox();
  const nav = await page.locator("nav.fixed").boundingBox();
  expect(footer!.y + footer!.height).toBeLessThan(nav!.y);
});

// Without media-src the browser refuses every track and episode.
test("the security policy lets the players load audio", async ({ request }) => {
  const csp = (await request.get("/pl")).headers()["content-security-policy"];
  expect(csp).toMatch(/media-src 'self' blob: https:/);
});

// The Docker build has no server secrets: a prerendered copy of these pages
// is an empty list that visitors see until the first refresh.
for (const path of ["/pl/records/plugins", "/pl/records/beats"]) {
  test(`${path} is rendered on request, not at build time`, async ({ request }) => {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    expect(response.headers()["x-nextjs-prerender"]).toBeUndefined();
  });
}
