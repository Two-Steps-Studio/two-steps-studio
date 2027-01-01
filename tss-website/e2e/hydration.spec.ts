import { expect, test, type Page } from "@playwright/test";

// Runs with E2E_DEV=1 (`npm run test:e2e:dev`): server HTML and the first
// client render must match, also when the browser has saved preferences
// (theme, animations off) that the server cannot know. Production React
// stays silent about attribute mismatches, so this needs `next dev`.

const PAGES = ["/pl", "/pl/journal", "/pl/games", "/pl/community", "/pl/settings", "/pl/profile", "/pl/notifications"];

async function logIn(page: Page, baseURL: string) {
  const cookie = await (await fetch("http://127.0.0.1:54329/__e2e/cookie")).text();
  const at = cookie.indexOf("=");
  await page.context().addCookies([{ name: cookie.slice(0, at), value: cookie.slice(at + 1), url: baseURL }]);
}

test.skip(({ isMobile }) => isMobile, "one viewport is enough to compare server and client HTML");

for (const path of PAGES) {
  test(`no hydration mismatch on ${path}`, async ({ page, baseURL }) => {
    await page.addInitScript(() => {
      localStorage.setItem("theme", "dark");
      localStorage.setItem("ui-animations", "off");
    });
    await logIn(page, baseURL!);
    const problems: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error" && /hydrat|didn't match|did not match/i.test(m.text())) problems.push(m.text().slice(0, 300));
    });
    await page.goto(path);
    await expect(page.locator("h1").first()).toBeVisible();
    await page.waitForTimeout(1500);
    expect(problems).toEqual([]);
  });
}

test("the footer shows the visitor's year, not the year the page was made", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" && /hydrat|didn't match|did not match/i.test(m.text())) problems.push(m.text().slice(0, 300));
  });
  await page.clock.setFixedTime(new Date("2031-06-01T12:00:00Z"));
  await page.goto("/pl");
  await expect(page.getByRole("contentinfo")).toContainText("© Two Steps Studio 2031");
  expect(problems).toEqual([]);
});
