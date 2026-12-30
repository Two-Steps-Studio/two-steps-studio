import { expect, test } from "@playwright/test";
import { appCalls, asDesktopApp } from "./desktop-app";
import { logIn, ownAddress } from "./session";

// The app's own settings and Windows notifications (tss-desktop's
// src-tauri/src/{settings,notify}.rs).

test.beforeEach(ownAddress);
test.beforeEach(({ page }) => logIn(page));

const SETTINGS = { version: "2.4.0", autostart: false, closeToTray: true, notifications: true };
const HEADING = "Aplikacja na tym komputerze";

test("the app's settings are switched from the site", async ({ page }) => {
  await asDesktopApp(page, { app_settings_get: SETTINGS });
  await page.goto("/pl/settings");
  await expect(page.getByRole("heading", { name: HEADING })).toBeVisible();
  await expect(page.getByText("Wersja aplikacji 2.4.0")).toBeVisible();
  const autostart = page.getByRole("switch", { name: "Uruchamiaj razem z Windowsem" });
  await expect(autostart).not.toBeChecked();
  await autostart.click();
  await expect(autostart).toBeChecked();
  expect(await appCalls(page)).toContainEqual(["app_settings_set", { setting: "autostart", on: true }]);
});

test("what the system cannot do is left out", async ({ page }) => {
  await asDesktopApp(page, { app_settings_get: { ...SETTINGS, autostart: null, notifications: null } });
  await page.goto("/pl/settings");
  await expect(page.getByRole("switch", { name: "Zostaw w zasobniku po zamknięciu okna" })).toBeChecked();
  await expect(page.getByRole("switch", { name: "Uruchamiaj razem z Windowsem" })).toHaveCount(0);
});

test("no app settings in a browser or in an older app", async ({ page }) => {
  await page.goto("/pl/settings");
  await expect(page.getByRole("heading", { name: "Wygląd" })).toBeVisible();
  await expect(page.getByRole("heading", { name: HEADING })).toHaveCount(0);
  await expect(page.getByText("Wersja aplikacji")).toHaveCount(0);
  await asDesktopApp(page);
  await page.goto("/pl/settings");
  await expect.poll(async () => (await appCalls(page)).some(([c]) => c === "app_settings_get")).toBe(true);
  await expect(page.getByText("Wersja aplikacji < 2.4.0")).toBeVisible();
  await expect(page.getByRole("heading", { name: HEADING })).toHaveCount(0);
});

test("news reach the hidden window as one notification, once", async ({ page }) => {
  await asDesktopApp(page);
  await page.addInitScript(() => {
    Object.defineProperty(document, "hidden", { get: () => true });
    if (!localStorage.getItem("tss-app-notified:111")) localStorage.setItem("tss-app-notified:111", "2026-12-08T09:25:00Z");
  });
  const told = async () => (await appCalls(page)).filter(([c]) => c === "app_notify").map(([, args]) => args);
  await page.goto("/pl/settings");
  await expect.poll(told).toEqual([
    { title: "mira skomentował(a) Twój wpis", text: "Wygląda świetnie, chętnie przetestuję!", path: expect.stringMatching(/^\/pl\/community\/.+/) },
  ]);
  expect(await page.evaluate(() => localStorage.getItem("tss-app-notified:111"))).toBe("2026-12-08T09:30:00Z");
});
