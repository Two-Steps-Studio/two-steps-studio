import { expect, test } from "@playwright/test";
import { ownAddress } from "./session";

test.beforeEach(ownAddress);
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "desktop", "the side menu is for big screens");
});

test("an island's pages open on hover and close when the mouse leaves", async ({ page }) => {
  await page.goto("/pl/games");
  const menu = page.getByRole("navigation", { name: "Menu główne" });
  const beats = page.getByRole("dialog", { name: "Records" }).getByRole("link", { name: "Beaty" });

  await expect(async () => {
    await page.mouse.move(900, 600);
    await menu.getByRole("link", { name: "Records" }).hover();
    await expect(beats).toBeVisible({ timeout: 1000 });
  }).toPass();
  await beats.hover();
  await expect(beats).toBeVisible();
  await page.mouse.move(900, 600);
  await expect(beats).toBeHidden();
});

test("the arrow opens an island's pages from the keyboard", async ({ page }) => {
  await page.goto("/pl/films");
  const arrow = page.getByRole("button", { name: "Podstrony: Dev" });
  const tools = page.getByRole("dialog", { name: "Dev" }).getByRole("link", { name: "Narzędzia" });

  await expect(async () => {
    await arrow.press("Enter");
    await expect(tools).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.keyboard.press("Escape");
  await expect(tools).toBeHidden();
  await expect(arrow).toBeFocused();
});

test("the menu shows the logo of the Films department", async ({ page }) => {
  await page.goto("/pl/films");
  await expect(page.getByRole("link", { name: "Strona główna" }).getByRole("img").first()).toHaveAttribute("src", /Films/);
});
