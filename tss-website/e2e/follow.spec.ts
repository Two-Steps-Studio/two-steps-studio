import { expect, test, type Page } from "@playwright/test";
import { logIn, ownAddress } from "./session";

test.beforeEach(ownAddress);

/** The database's answer to the click on "Obserwuj". */
async function answerFollow(page: Page, status: number, code?: string) {
  await page.route("**/rest/v1/follows*", (route) =>
    route.fulfill({
      status,
      headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" },
      contentType: "application/json",
      body: code ? JSON.stringify({ code, message: "refused" }) : "",
    })
  );
}

for (const path of ["/pl/u/mira", "/pl/games/skyward-isles"]) {
  test(`following works on ${path}`, async ({ page }) => {
    await logIn(page);
    await answerFollow(page, 201);
    await page.goto(path);
    await page.getByRole("button", { name: "Obserwuj", exact: true }).click();
    await expect(page.getByRole("button", { name: "Obserwujesz" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Obserwujący: 1")).toBeVisible();
  });
}

test("a refused follow says why", async ({ page }) => {
  await logIn(page);
  await answerFollow(page, 403, "42501");
  await page.goto("/pl/u/mira");
  await page.getByRole("button", { name: "Obserwuj", exact: true }).click();
  await expect(page.getByText("Nie udało się z tego konta. Potwierdź adres e-mail z wiadomości od nas i zaloguj się ponownie.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Obserwuj", exact: true })).toBeEnabled();
});

test("following something already followed is not an error", async ({ page }) => {
  await logIn(page);
  await answerFollow(page, 409, "23505");
  await page.goto("/pl/u/mira");
  await page.getByRole("button", { name: "Obserwuj", exact: true }).click();
  await expect(page.getByRole("button", { name: "Obserwujesz" })).toBeVisible();
});

test("the Following tab lists what is followed, also without posts", async ({ page }) => {
  await logIn(page);
  await page.goto("/pl/community?feed=following");
  await expect(page.getByRole("list", { name: "Obserwowane" }).getByRole("link", { name: "Pixel Courier" })).toBeVisible();
  await expect(page.getByText("nie mają jeszcze wpisów")).toBeVisible();
});
