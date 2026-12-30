import { expect, test, type Page } from "@playwright/test";
import { appCalls, asDesktopApp, emitFromApp } from "./desktop-app";
import { logIn, ownAddress } from "./session";

// Our own dialogs, bubbles, lists and calendar in place of the browser's
// (components/native-ui/, components/ui/{confirm,date-field}).

test.beforeEach(ownAddress);

test("deleting asks in the site's own dialog", async ({ page }) => {
  let dialogs = 0;
  page.on("dialog", (d) => (dialogs++, void d.dismiss()));
  let deleted = 0;
  await logIn(page);
  await page.route(/\/api\/games\?id=/, (r) => (deleted++, r.fulfill({ json: { success: true } })));
  await page.goto("/pl/dev/games");
  const remove = page.getByRole("button", { name: "Usuń" }).first();
  await remove.click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("Czy na pewno chcesz usunąć tę grę?");
  await dialog.getByRole("button", { name: "Anuluj" }).click();
  await expect(dialog).toHaveCount(0);
  expect(deleted).toBe(0);
  await remove.click();
  await dialog.getByRole("button", { name: "Usuń" }).click();
  await expect.poll(() => deleted).toBe(1);
  expect(dialogs).toBe(0);
});

test("a form says what is missing in the site's language", async ({ page }) => {
  await page.goto("/pl/login");
  await page.locator('button[type="submit"]').click();
  await expect(page.getByRole("alert").filter({ hasText: "Wypełnij to pole." })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeFocused();
  await page.getByLabel("Email").fill("kenic");
  await expect(page.getByText("Wypełnij to pole.")).toHaveCount(0);
  await page.getByLabel(/Hasło/).fill("x");
  await page.locator('button[type="submit"]').click();
  await expect(page.getByText("To nie wygląda na adres e-mail.")).toBeVisible();
});

test("tick boxes and opening lines are drawn by the page and still work", async ({ page }) => {
  await page.goto("/pl/registration");
  const terms = page.locator("#terms");
  expect(await terms.evaluate((el) => getComputedStyle(el).appearance)).toBe("none");
  await page.locator('label[for="terms"]').click({ position: { x: 5, y: 5 } });
  await expect(terms).toBeChecked();

  await page.goto("/pl/records/plugins/voiceshift");
  const more = page.locator("details");
  await expect(more.locator("li").first()).toBeHidden();
  await more.locator("summary").press("Enter");
  await expect(more.locator("li").first()).toBeVisible();
});

test.describe("with a mouse", () => {
  test.skip(({ isMobile }) => isMobile, "phones keep their own pickers and have no hover");

  test("a title shows as our bubble and comes back on leaving", async ({ page }) => {
    await page.goto("/pl/dev/tools#graphics");
    const swatch = page.locator("button[title]").first();
    const title = (await swatch.getAttribute("title"))!;
    const handle = (await swatch.elementHandle())!;
    await swatch.hover();
    await expect(page.getByRole("tooltip")).toHaveText(title);
    expect(await handle.getAttribute("title")).toBeNull();
    await page.evaluate(() => document.dispatchEvent(new Event("scroll")));
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await expect(page.getByRole("tooltip")).toHaveText(title);
    await page.mouse.move(0, 0);
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    expect(await handle.getAttribute("title")).toBe(title);
  });

  test("lists are drawn by the page and still work", async ({ page }) => {
    await page.goto("/pl/dev/tools#music");
    const list = page.locator("#dt-scale-type");
    expect(await list.evaluate((el) => getComputedStyle(el).appearance)).toBe("base-select");
    await list.click();
    await page.locator("#dt-scale-type option").nth(2).click();
    expect(await list.evaluate((el: HTMLSelectElement) => el.selectedIndex)).toBe(2);
  });

  test("the calendar sets the day and keeps the hour", async ({ page }) => {
    await page.goto("/pl/dev/tools#discord");
    const field = page.locator("#dt-timestamp");
    await field.fill("2027-02-10T18:30");
    await field.locator("..").getByRole("button", { name: "Wybierz datę" }).click();
    await page.getByRole("button", { name: "Następny miesiąc" }).click();
    await page.getByRole("button", { name: /5 marca 2027/ }).first().click();
    await expect(field).toHaveValue("2027-03-05T18:30");
  });

  test("right click: the app's own menu, on the website the browser's", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/pl/login");
    await page.getByLabel("Email").click({ button: "right" });
    await expect(page.getByRole("menu")).toHaveCount(0);

    await asDesktopApp(page);
    await page.goto("/pl/login");
    const email = page.getByLabel("Email");
    await page.evaluate(() => navigator.clipboard.writeText("kenic@example.com"));
    await email.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Wklej" }).click();
    await expect(email).toHaveValue("kenic@example.com");
    await page.locator("h1").first().click({ button: "right" });
    await expect(page.getByRole("menu")).toHaveCount(0);
  });

  test("the app offers an update in the site's dialog", async ({ page }) => {
    await asDesktopApp(page, { app_message_take: { kind: "update-available", version: "2.3.0", current: "2.2.0" } });
    await page.goto("/pl/login");
    await expect(page.getByRole("alertdialog")).toContainText("Wersja 2.3.0 jest gotowa do pobrania. Masz 2.2.0.");
    await page.getByRole("button", { name: "Zaktualizuj" }).click();
    await expect(page.getByText("Pobieram aktualizację...")).toBeVisible();
    expect(await appCalls(page)).toContainEqual(["app_update_answer", { install: true }]);
    await emitFromApp(page, "app-update-progress", 42);
    await expect(page.getByText("Pobieram aktualizację... 42%")).toBeVisible();
  });

  test("the app says where a downloaded file went", async ({ page }) => {
    await asDesktopApp(page);
    await page.goto("/pl/login");
    await expect.poll(async () => (await appCalls(page)).length).toBeGreaterThan(0);
    await emitFromApp(page, "app-download", { name: "ikona.png", success: true });
    await expect(page.getByText("Zapisano w Pobranych")).toBeVisible();
    await expect(page.getByText("ikona.png")).toBeVisible();
  });
});

test.describe("a site deployed while the app is open", () => {
  const hide = (page: Page, hidden: boolean) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);

  /** The app open on the sign-in page, then a deploy. Counts how often the page loaded. */
  async function openBeforeDeploy(page: Page) {
    let build = "old";
    let loads = 0;
    await asDesktopApp(page);
    await page.clock.install();
    await page.route("**/api/health", (r) => r.fulfill({ json: { ok: true, build } }));
    page.on("domcontentloaded", () => loads++);
    const known = page.waitForResponse("**/api/health");
    await page.goto("/pl/login");
    await known;
    build = "new";
    return () => loads;
  }

  test("loads while nobody looks", async ({ page }) => {
    const loads = await openBeforeDeploy(page);
    await page.clock.fastForward("11:00");
    expect(loads()).toBe(1);
    await hide(page, true);
    await page.clock.fastForward("11:00");
    await expect.poll(loads).toBe(2);
  });

  test("loads when the person comes back", async ({ page }) => {
    const loads = await openBeforeDeploy(page);
    await page.clock.fastForward("11:00");
    await hide(page, false);
    await expect.poll(loads).toBe(2);
  });

  test("waits while something is typed", async ({ page }) => {
    const loads = await openBeforeDeploy(page);
    await page.locator('input[type="email"]').fill("kenic@example.com");
    await hide(page, true);
    const asked = page.waitForResponse("**/api/health");
    await page.clock.fastForward("11:00");
    await asked;
    await page.waitForTimeout(300);
    expect(loads()).toBe(1);
  });
});
