import { expect, test } from "@playwright/test";

// /dashboard, the live screen. Its numbers come from four public endpoints.
test("the live screen changes views, keeps the one that was picked and leads back", async ({ page }) => {
  await page.route("**/api/stats", (r) =>
    r.fulfill({ json: { total_members: 57, online_users: 15, total_voice_minutes: 900, messages_today: 6, bot_online: true } }));
  await page.route("**/api/dashboard-leaderboard", (r) => r.fulfill({ json: { byLevel: [{ id: "1", username: "mira", level: 27 }], byMoney: [] } }));
  await page.route("**/api/dashboard-activity", (r) =>
    r.fulfill({ json: { events: [{ type: "level_up", username: "ola", detail: "poziom 12", created_at: new Date().toISOString() }] } }));
  // A failing source must not take the rest of the screen with it.
  await page.route("**/api/site-stats-history", (r) => r.fulfill({ status: 500, json: { error: "down" } }));

  await page.goto("/en/dashboard");
  // The side menu shows the same number.
  await expect(page.locator("#content").getByText("57", { exact: true })).toBeVisible();
  await expect(page.getByText("Bot is running")).toBeVisible();

  await page.getByRole("button", { name: "Ranking" }).click();
  await expect(page.getByRole("region", { name: "Highest level" }).getByText("mira")).toBeVisible();
  await page.getByRole("button", { name: "Live" }).click();
  await expect(page.getByText("ola reaches level 12")).toBeVisible();
  await expect(page.getByRole("button", { name: "Change views automatically" })).toBeVisible();

  await page.getByRole("link", { name: "Back to the site" }).click();
  await expect(page).toHaveURL(/\/en$/);
});
