import { expect, test } from "@playwright/test";
import { ownAddress } from "./session";

// What a guest needs on a phone, where the header and the menu have less room.

test.beforeEach(ownAddress);

test("a guest can switch the language without the desktop header", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phones only: the desktop header has the switch");
  await page.goto("/pl/contact");
  await page.locator("footer").getByRole("button", { name: "EN" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/en/contact");
});

test("a phone is offered the link instead of the installer", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phones only");
  await page.goto("/pl");
  await expect(page.locator("main").getByRole("link", { name: "Dołącz do nas" })).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Pobierz aplikację" })).toBeHidden();
  await page.goto("/pl/download");
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", {
      value: async (data: ShareData) => document.documentElement.setAttribute("data-shared", data.url ?? ""),
    });
  });
  await page.getByRole("button", { name: "Wyślij link" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-shared", /\/pl\/download$/);
});

test("signing up with Discord comes first and keeps the way back", async ({ page }) => {
  await page.goto("/pl/registration?next=/pl/community");
  // A Google account could not post, comment or follow.
  await expect(page.getByRole("button", { name: "Google" })).toHaveCount(0);
  const request = page.waitForRequest("**/auth/v1/authorize*");
  await page.route("**/auth/v1/authorize*", (route) => route.abort());
  await page.getByRole("button", { name: "Discord" }).click();
  const url = new URL((await request).url());
  expect(url.searchParams.get("provider")).toBe("discord");
  expect(new URL(url.searchParams.get("redirect_to")!).searchParams.get("next")).toBe("/pl/community");
});

test("an invited person signs up with the form, which counts the invitation", async ({ page }) => {
  await page.goto("/pl/registration?ref=123");
  await expect(page.locator("#email")).toBeVisible();
  await expect(page.getByRole("button", { name: "Discord" })).toHaveCount(0);
});

test("the sign-in card does not push the page around", async ({ page }) => {
  await page.goto("/pl/login");
  // The card is in the server's HTML, not added by the browser later.
  const html = await (await page.request.get("/pl/login")).text();
  expect(html).toContain('id="password"');
});
