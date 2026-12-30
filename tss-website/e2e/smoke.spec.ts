import { expect, test, type Page } from "@playwright/test";
import { logIn, ownAddress } from "./session";

// Every page here must render its heading with no uncaught error. Data comes
// from e2e/mock-supabase.mjs.

test.beforeEach(ownAddress);

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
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
  ["/pl/records/beats", /Beaty/],
  ["/pl/records/music", /Muzyka/],
  ["/pl/records/podcasts", /Podcasty/],
  ["/pl/games/about", /O grach/],
  ["/pl/dev/about", /O nas/],
  ["/pl/dev/tools", /Narzędzia/],
  ["/pl/studio", /Studio/],
  ["/pl/contact", /Kontakt/],
  ["/pl/recruitment", /Rekrutacja/],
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
  ["/pl/admin/moderation", /Moderacja/],
  ["/pl/admin/tasks", /Zadania/],
  ["/pl/admin/recruitment", /Rekrutacja/],
  ["/pl/admin/pages", /Strony projektów/],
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

test("the menu opens an island's page directly", async ({ page, isMobile }) => {
  await page.goto("/pl");
  // Beside the menu on a big screen, in the "Islands" panel on a phone.
  await page.getByRole("button", { name: isMobile ? "Wyspy" : "Podstrony: Records" }).click();
  await page.getByRole("link", { name: "Wtyczki", exact: true }).first().click();
  await expect(page).toHaveURL(/\/pl\/records\/plugins$/);
  const pill = page.getByRole("navigation", { name: "Na wyspie" }).getByRole("link", { name: "Wtyczki" });
  // The page transition shows the old and the new copy together for a moment.
  await expect(pill).toHaveCount(1);
  await expect(pill).toHaveAttribute("aria-current", "page");
});

test("Discover shows the free plugins, and what is new on the island beside the map", async ({ page, isMobile }) => {
  await page.goto("/pl");
  await expect(page.getByRole("region", { name: "Darmowe wtyczki audio" }).getByRole("link", { name: /CineView/ })).toHaveAttribute("href", "/pl/records/plugins/cineview");
  if (isMobile) return; // The list of islands stands below the map there.
  const list = page.getByRole("navigation", { name: "Wyspy studia" });
  await list.getByRole("link", { name: "Games" }).hover();
  await expect(list.locator('a[href^="/pl/games/"]')).toBeVisible();
});

test("a beat shows the price of the licence that is picked", async ({ page }) => {
  await page.goto("/pl/records/beats");
  const beat = page.locator("article").first();
  await expect(beat).toContainText("DARMOWY");
  await beat.getByRole("button", { name: "Premium" }).click();
  await expect(beat).toContainText("59.99 PLN");
  await expect(beat).not.toContainText("DARMOWY");
});

test("a beat without a recording is announced, not sold", async ({ page }) => {
  await page.goto("/pl/records/beats");
  await expect(page.locator("article")).toHaveCount(1);
  const upcoming = page.getByRole("listitem").filter({ hasText: "Summer Vibes" });
  await expect(upcoming).toBeVisible();
  await expect(upcoming.getByRole("button")).toHaveCount(0);
});

test("a project page leads on to other projects, never to itself", async ({ page }) => {
  await page.goto("/pl/games/pixel-courier");
  const more = page.getByRole("region", { name: "Zobacz też" });
  await expect(more.getByRole("link")).toHaveCount(3);
  await expect(more.getByRole("link", { name: /Pixel Courier/ })).toHaveCount(0);
});

test("the list beside the map points out its island", async ({ page, isMobile }) => {
  test.skip(isMobile, "needs a mouse");
  await page.goto("/pl");
  await page.getByRole("navigation", { name: "Wyspy studia" }).getByRole("link", { name: /Games/ }).hover();
  await expect(page.locator("[data-island][data-dimmed]")).toHaveCount(4);
  await expect(page.locator('[data-island="1"]')).not.toHaveAttribute("data-dimmed");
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
test("the Records island shows its plugins", async ({ page }) => {
  await page.goto("/pl/records");
  await page.getByRole("link", { name: /CineView/ }).click();
  await expect(page).toHaveURL(/\/pl\/records\/plugins\/cineview$/);
  // The page transition shows the old and the new copy together for a moment.
  await expect(page.getByRole("link", { name: /^Instalator CineView/ })).toHaveCount(1);
  await expect(page.getByRole("link", { name: /^ZIP CineView/ })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "CineView" })).toBeVisible();
  expect((await page.goto("/pl/records/plugins/no-such-plugin"))!.status()).toBe(404);
});

test("search finds an audio plugin", async ({ page }) => {
  await page.goto("/pl/search?q=voiceshift");
  await page.locator("#content").getByRole("link", { name: /VoiceShift/ }).click();
  await expect(page).toHaveURL(/\/pl\/records\/plugins\/voiceshift$/);
});

test("search offers projects before anything is typed", async ({ page }) => {
  await page.goto("/pl/search");
  await expect(page.getByRole("heading", { name: "Najnowsze projekty" })).toBeVisible();
});

for (const path of ["/pl/records/plugins", "/pl/records/beats"]) {
  test(`${path} is rendered on request, not at build time`, async ({ request }) => {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    expect(response.headers()["x-nextjs-prerender"]).toBeUndefined();
  });
}

test("the language can be changed in settings", async ({ page }) => {
  await logIn(page);
  await page.goto("/pl/settings");
  await page.getByRole("group", { name: "Język / Language" }).getByRole("button", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en\/settings/);
  await expect(page.locator("h1").first()).toContainText("Settings");
});

test("a browser without AVIF gets the painted islands as WebP", async ({ page }) => {
  await page.route("**/*.avif", (route) => route.fulfill({ contentType: "image/avif", body: "not a picture" }));
  await page.goto("/pl");
  await expect(page.locator('[data-island] image[href$=".webp"]')).toHaveCount(5);
});

test("moderation: a nick and picture change needs a reason and reaches the server", async ({ page }) => {
  await logIn(page);
  await page.goto("/pl/admin/moderation?user=222");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("mira", { exact: false }).first()).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Zapisz" })).toBeDisabled();
  await dialog.getByLabel("Zmień nick i adres profilu").check();
  await dialog.getByLabel("Nowy nick", { exact: true }).fill("user-1234");
  await dialog.getByLabel("Powód").selectOption("offensive");
  const sent = page.waitForRequest((r) => r.url().endsWith("/api/moderation/profiles") && r.method() === "POST");
  await dialog.getByRole("button", { name: "Zapisz" }).click();
  expect((await sent).postDataJSON()).toMatchObject({ user_id: "222", nick: "user-1234", remove_avatar: false, reason: "offensive", lock_days: 7 });
  await expect(page.getByText("Osoba dostała powiadomienie z powodem", { exact: false })).toBeVisible();
  await expect(dialog).toBeHidden();
});
