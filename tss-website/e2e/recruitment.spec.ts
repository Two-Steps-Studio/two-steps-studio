import { expect, test } from "@playwright/test";
import { logIn, ownAddress } from "./session";

test.beforeEach(ownAddress);

test("applying for an open role picks it in the form and sends it", async ({ page }) => {
  await page.goto("/pl/recruitment");
  await expect(page.getByRole("heading", { name: "Programista Unity" })).toHaveCount(0); // closed
  await page.getByRole("button", { name: /Zgłoś się: Grafik 3D/ }).click();
  await expect(page.getByLabel("Na co się zgłaszasz")).toHaveValue(/c1$/);
  await expect(page.getByLabel("Dział", { exact: true })).toHaveCount(0);
  await page.getByLabel("Imię lub nick").fill("Ola");
  await page.getByLabel("E-mail", { exact: true }).fill("ola@example.com");
  await page.locator("#discord").fill("ola.blend");
  await page.getByLabel("Doświadczenie").fill("Blender");
  await page.getByLabel(/Dlaczego/).fill("Gry");
  const sent = page.waitForRequest("**/api/recruitment");
  await page.getByRole("button", { name: "Wyślij zgłoszenie" }).click();
  expect((await sent).postDataJSON()).toMatchObject({ role_id: "00000000-0000-4000-8000-0000000000c1", locale: "pl" });
  await expect(page.getByRole("heading", { name: "Mamy Twoje zgłoszenie" })).toBeVisible();
});

test("a link to one ad opens with it picked, and a wrong portfolio is refused", async ({ page }) => {
  await page.goto("/en/recruitment?role=00000000-0000-4000-8000-0000000000c2");
  await expect(page.locator("#role")).toHaveValue(/c2$/);
  const res = await page.request.post("/api/recruitment", {
    data: { area: "dev", position: "x", name: "x", email: "x@example.com", discord: "x", experience: "x", motivation: "x", portfolio: "javascript:alert(1)" },
  });
  expect(res.status()).toBe(400);
});

test("a candidate moves to the next step", async ({ page }) => {
  await logIn(page);
  await page.goto("/pl/admin/recruitment");
  const ola = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Ola" }) });
  await expect(ola.getByRole("link", { name: "Napisz maila" })).toHaveAttribute("href", /^mailto:ola@example\.com\?subject=/);
  const saved = page.waitForRequest((r) => r.url().includes("/api/admin/recruitment") && r.method() === "PATCH");
  await ola.getByRole("button", { name: "Zaproś na rozmowę" }).click();
  expect((await saved).postDataJSON()).toMatchObject({ status: "talk" });
  await expect(ola).toHaveCount(0);
  await page.getByRole("button", { name: /^Rozmowa/ }).click();
  await expect(ola).toBeVisible();
});

test("the ads tab lists open and hidden ads", async ({ page }) => {
  await logIn(page);
  await page.goto("/pl/admin/recruitment?tab=roles");
  await expect(page.getByRole("heading", { name: "Programista Unity" })).toBeVisible();
  await page.getByRole("button", { name: "Nowe ogłoszenie" }).click();
  await expect(page.getByLabel("Kogo szukamy")).toBeVisible();
});
