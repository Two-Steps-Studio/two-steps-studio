import { expect, test } from "@playwright/test";
import { ownAddress } from "./session";

test.beforeEach(ownAddress);
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "desktop", "the side menu is for big screens");
});

test("an island's pages open inside the menu, one island at a time", async ({ page }) => {
  await page.goto("/pl/games");
  const menu = page.getByRole("navigation", { name: "Menu główne" });
  const library = menu.getByRole("link", { name: "Biblioteka" });
  const beats = menu.getByRole("link", { name: "Beaty" });
  const arrow = menu.getByRole("button", { name: "Podstrony: Records" });

  // The island you are on is open already.
  await expect(library).toBeInViewport();
  await expect(beats).not.toBeInViewport();

  await arrow.click();
  await expect(arrow).toHaveAttribute("aria-expanded", "true");
  await expect(beats).toBeInViewport();
  await expect(library).not.toBeInViewport();
  const [bar, link] = [await menu.boundingBox(), await beats.boundingBox()];
  expect(link!.x + link!.width).toBeLessThanOrEqual(bar!.x + bar!.width);

  await beats.click();
  await expect(page).toHaveURL(/\/records\/beats$/);
  await expect(beats).toHaveAttribute("aria-current", "page");
  await arrow.click();
  await expect(beats).not.toBeInViewport();
});

test("the arrow opens an island's pages from the keyboard", async ({ page }) => {
  await page.goto("/pl/films");
  const menu = page.getByRole("navigation", { name: "Menu główne" });
  const tools = menu.getByRole("link", { name: "Narzędzia" });

  await menu.getByRole("button", { name: "Podstrony: Dev" }).press("Enter");
  await expect(tools).toBeInViewport();
  await page.keyboard.press("Tab");
  await expect(tools).toBeFocused();
});

test("scrolling the map under a resting mouse does not dim the islands", async ({ page }) => {
  await page.goto("/pl");
  const map = page.locator(".city-viewport > svg");
  const dimmed = page.locator("[data-island][data-dimmed]");
  await map.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY));
  // Pointing at an island does dim the others.
  await expect(async () => {
    await page.mouse.move(600, 420);
    await page.mouse.move(610, 430);
    await expect(dimmed).not.toHaveCount(0, { timeout: 500 });
  }).toPass();
  await page.mouse.wheel(0, 300);
  await expect(dimmed).toHaveCount(0);
  await page.waitForTimeout(400);
  await expect(dimmed).toHaveCount(0);
  await expect(map).not.toHaveAttribute("data-paused");
});

test("the menu shows the logo of the Films department", async ({ page }) => {
  await page.goto("/pl/films");
  await expect(page.getByRole("link", { name: "Strona główna" }).getByRole("img").first()).toHaveAttribute("src", /Films/);
});
