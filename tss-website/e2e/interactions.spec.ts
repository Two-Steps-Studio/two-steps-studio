import { expect, test } from "@playwright/test";
import { logIn, ownAddress } from "./session";

// The clicks people make most: log in, quick search, switch language.
// Data and the password check come from e2e/mock-supabase.mjs.

test.beforeEach(ownAddress);

test("logs in with email and password and lands where they came from", async ({ page }) => {
  await page.goto("/pl/login?next=/pl/notifications");
  await page.getByLabel("Email").fill("kenic@example.com");
  await page.getByLabel(/Hasło/).fill("goodpass");
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL((url) => url.pathname === "/pl/notifications");
  await expect(page.locator("h1").first()).toContainText("Powiadomienia");
});

test("wrong password shows an error and stays on login", async ({ page }) => {
  await page.goto("/pl/login");
  await page.getByLabel("Email").fill("kenic@example.com");
  await page.getByLabel(/Hasło/).fill("wrong");
  await page.locator('button[type="submit"]').click();
  await expect(page.getByRole("alert").filter({ hasText: "Nieprawidłowy e-mail lub hasło." })).toBeVisible();
  await expect(page.getByLabel(/Hasło/)).toHaveAttribute("aria-invalid", "true");
  await expect(page).toHaveURL((url) => url.pathname === "/pl/login");
});

test.describe("desktop top bar", () => {
  test.skip(({ isMobile }) => isMobile, "the top bar is desktop-only");

  test("Ctrl+K focuses search and shows live results", async ({ page }) => {
    await page.goto("/pl/journal");
    const box = page.getByRole("combobox");
    // Shortcuts work once React runs, about 0.1 s after the page has loaded.
    await expect(async () => {
      await page.keyboard.press("Control+k");
      await expect(box).toBeFocused({ timeout: 250 });
    }).toPass({ timeout: 5000 });
    await box.fill("Skyward");
    await expect(page.getByRole("option", { name: /Skyward Isles/ }).first()).toBeVisible();
  });

  test("language switch keeps the page and changes the language", async ({ page }) => {
    await page.goto("/pl/journal");
    await page.getByRole("button", { name: "EN", exact: true }).click();
    await expect(page).toHaveURL((url) => url.pathname === "/en/journal");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});

const POST = "/pl/community/a0000000-0000-4000-8000-000000000002";

test("a guest who reacts to a post is sent to log in and back", async ({ page }) => {
  await page.goto(POST);
  await page.getByRole("button", { name: /Reakcja/ }).first().click();
  await expect(page).toHaveURL((url) => url.pathname === "/pl/login" && url.searchParams.get("next") === POST);
});

test("deleting a post can be called off, and tried again after a failure", async ({ page }) => {
  await logIn(page);
  await page.goto(POST);
  let deletes = 0;
  await page.route("**/rest/v1/posts*", (route) => {
    if (route.request().method() !== "DELETE") return route.continue();
    deletes += 1;
    return route.fulfill({ status: 503, headers: { "access-control-allow-origin": "*" }, body: '{"message":"down"}' });
  });
  const post = page.locator("article").first();
  await post.getByRole("button", { name: "Usuń" }).click();
  await post.getByRole("button", { name: "Anuluj" }).click();
  expect(deletes).toBe(0);
  await post.getByRole("button", { name: "Usuń" }).click();
  await post.getByRole("button", { name: "Na pewno usunąć?" }).click();
  await expect(post.getByRole("alert")).toBeVisible();
  await expect(post.getByRole("button", { name: "Na pewno usunąć?" })).toBeEnabled();
});

test("a refused meeting keeps what was typed", async ({ page }) => {
  await logIn(page);
  await page.goto("/pl/team/games");
  await page.getByRole("button", { name: /Zaplanuj/ }).click();
  await page.locator("#meeting-title").fill("Przegląd wysp");
  await page.locator("#meeting-agenda").fill("Mosty i duszki");
  await page.locator("#meeting-duration").selectOption("30");
  await page.locator("#meeting-start").fill("2020-01-01T10:00"); // in the past
  await page.locator('form:has(#meeting-title) button[type="submit"]').click();
  await expect(page.locator("form:has(#meeting-title)").getByRole("alert")).toBeVisible();
  await expect(page.locator("#meeting-title")).toHaveValue("Przegląd wysp");
  await expect(page.locator("#meeting-agenda")).toHaveValue("Mosty i duszki");
  await expect(page.locator("#meeting-duration")).toHaveValue("30");
});

for (const [path, api] of [["/pl/admin/newsletter", "newsletter"], ["/pl/admin/events", "events"], ["/pl/admin/bot", "settings"], ["/pl/admin/recruitment", "recruitment"]]) {
  test(`${path} says so when it cannot load, and retries`, async ({ page }) => {
    await logIn(page);
    let down = true;
    await page.route(`**/api/admin/${api}*`, (route) => (down ? route.fulfill({ status: 500, body: '{"error":"down"}' }) : route.continue()));
    await page.goto(path);
    await expect(page.getByText("Nie udało się wczytać danych.")).toBeVisible();
    down = false;
    await page.getByRole("button", { name: "Spróbuj ponownie" }).click();
    await expect(page.locator("h1").first()).toBeVisible();
  });
}

// The desktop app has no address bar: this link is the only way in there.
test("an admin gets to the panel from the menu, others don't see the way", async ({ page, isMobile }) => {
  const link = page.getByRole("link", { name: "Panel admina" });
  await logIn(page);
  await page.goto(isMobile ? "/pl/profile" : "/pl");
  await link.click();
  await expect(page).toHaveURL((url) => url.pathname === "/pl/admin");

  await page.route("**/api/admin/auth", (route) => route.fulfill({ json: { isAdmin: false } }));
  const checked = page.waitForResponse("**/api/admin/auth");
  await page.goto(isMobile ? "/pl/profile" : "/pl");
  await checked;
  await expect(page.getByRole("link", { name: isMobile ? "Profil" : "Ustawienia" }).first()).toBeVisible();
  await expect(link).toHaveCount(0);
});

// A mailto: link alone opens an empty tab where no mail program is set.
test("the contact page copies the address and leaves the subject empty", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/pl/contact");
  await expect(page.getByLabel("Temat")).toHaveValue("");
  await page.getByRole("button", { name: /two\.steps\.studio\.contact.*Skopiuj adres/ }).click();
  await expect(page.getByText("Adres skopiowany")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("two.steps.studio.contact@gmail.com");
  await expect(page.getByRole("link", { name: "Otwórz w programie pocztowym" })).toHaveAttribute("href", /^mailto:/);
});
