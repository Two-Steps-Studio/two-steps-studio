import { expect, test } from "@playwright/test";

// The clicks people make most: log in, quick search, switch language.
// Data and the password check come from e2e/mock-supabase.mjs.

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
  await expect(page.getByText(/Nieprawidłowy|niepoprawn|Błąd logowania/i).first()).toBeVisible();
  await expect(page).toHaveURL((url) => url.pathname === "/pl/login");
});

test.describe("desktop top bar", () => {
  test.skip(({ isMobile }) => isMobile, "the top bar is desktop-only");

  test("Ctrl+K focuses search and shows live results", async ({ page }) => {
    await page.goto("/pl/journal");
    await page.keyboard.press("Control+k");
    const box = page.getByRole("combobox");
    await expect(box).toBeFocused();
    await box.fill("Skyward");
    await expect(page.getByRole("option", { name: /Skyward Isles/ }).first()).toBeVisible();
  });

  test("language switch keeps the page and changes the language", async ({ page }) => {
    await page.goto("/pl/journal");
    await page.getByRole("button", { name: /Język/ }).click();
    await page.getByRole("button", { name: "EN", exact: true }).click();
    await expect(page).toHaveURL((url) => url.pathname === "/en/journal");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});
