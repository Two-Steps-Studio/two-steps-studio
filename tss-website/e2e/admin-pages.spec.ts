import { expect, test } from "@playwright/test";
import { logIn, ownAddress } from "./session";

test.beforeEach(ownAddress);
test.beforeEach(async ({ page }) => { await logIn(page); });

test("a leftover page is found, fixed and deleted from the panel", async ({ page }) => {
  await page.goto("/pl/admin/pages");
  await expect(page.getByRole("heading", { name: "Noc w lesie" })).toHaveCount(0); // a person's project
  await page.getByRole("button", { name: /^Do poprawy/ }).click();
  const row = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Stary prototyp" }) });
  await expect(row).toContainText("nie ma gry w katalogu");

  await row.getByRole("button", { name: /^Edytuj/ }).click();
  await page.getByLabel("Krótki opis (PL)").fill("Prototyp gry o latających wyspach i mostach.");
  const saved = page.waitForRequest((r) => r.url().includes("/api/admin/pages?id=") && r.method() === "PUT");
  await page.getByRole("button", { name: "Zapisz zmiany" }).click();
  expect((await saved).postDataJSON()).toMatchObject({ summary_pl: "Prototyp gry o latających wyspach i mostach.", slug: "stary-prototyp-10" });

  await row.getByRole("button", { name: "Usuń" }).click();
  const deleted = page.waitForRequest((r) => r.url().includes("/api/admin/pages?id=") && r.method() === "DELETE");
  await page.getByRole("alertdialog").getByRole("button", { name: "Usuń" }).click();
  await deleted;
  await expect(row).toHaveCount(0);
});

test("a game's page points to the game, opened in the catalogue", async ({ page }) => {
  await page.goto("/pl/admin/pages");
  const row = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Pixel Courier" }) });
  await expect(row.getByRole("button", { name: "Usuń" })).toHaveCount(0);
  await row.getByRole("button", { name: /^Edytuj/ }).click();
  await expect(page.getByLabel("Krótki opis (PL)")).toBeVisible();
  await expect(page.getByLabel("Widoczność")).toHaveCount(0); // set in the catalogue
  await page.getByRole("button", { name: "Strony projektów" }).click();
  await row.getByRole("link", { name: "Katalog gier" }).click();
  // The page streams in, so for a moment the form can be there twice, also
  // between two checks: they are tried again together.
  const title = page.locator("#f-title");
  await expect(async () => {
    await expect(title).toHaveCount(1);
    await expect(title).toHaveValue("Pixel Courier", { timeout: 1_000 });
  }).toPass({ timeout: 10_000 });
});

test("a role in a team changes without adding the person again", async ({ page }) => {
  await page.goto("/pl/admin/teams");
  const sent = page.waitForRequest((r) => r.url().endsWith("/api/admin/teams") && r.method() === "POST");
  await page.getByLabel("Rola: mira").selectOption("lead");
  expect((await sent).postDataJSON()).toMatchObject({ person: "222", role: "lead" });
});

test("a panel low in the menu still opens at its title", async ({ page, isMobile }) => {
  await page.goto("/pl/admin/pages");
  await expect(page.getByRole("heading", { name: "Strony projektów" })).toBeInViewport();
  if (isMobile) await expect(page.getByRole("link", { name: "Strony projektów" })).toBeInViewport({ ratio: 0.5 });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});
