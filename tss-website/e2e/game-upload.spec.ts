import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { logIn, ownAddress } from "./session";

test.beforeEach(ownAddress);
test.beforeEach(async ({ page }) => { await logIn(page); });

/** A folder like the one Unity writes. */
function unityBuild(info: TestInfo, files = ["Pixel.exe", "UnityPlayer.dll", "Pixel_Data/level0", "Pixel_BurstDebugInformation_DoNotShip/a.txt"]) {
  const root = info.outputPath("Build");
  for (const file of files) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), "0123456789");
  }
  return root;
}

type AdminGame = { id: number; title: string; thumbnail_url: null; slug: string; status: string; visibility: string; current: { version: string; executable_path: string } | null; versions: string[] };

/** The panel's API with a memory, as the mock Supabase stores nothing. */
async function server(page: Page, games: AdminGame[], failOnce?: string) {
  const uploaded: string[] = [];
  let release = { version: "", executable_path: "" }, gameId = 0;
  await page.route("**/api/admin/games", (r) => r.fulfill({ json: { data: games } }));
  await page.route("**/api/games", (r) => {
    const body = r.request().postDataJSON();
    if (r.request().method() === "POST") {
      games.push({ id: 9, thumbnail_url: null, slug: "nowa", current: null, versions: [], ...body });
      return r.fulfill({ json: { data: { id: 9 } } });
    }
    Object.assign(games.find((g) => g.id === body.id)!, body);
    return r.fulfill({ json: { data: {} } });
  });
  await page.route("**/api/admin/games/*/releases", (r) => {
    gameId = Number(r.request().url().split("/").at(-2));
    release = r.request().postDataJSON();
    return r.fulfill({ json: { data: { id: "rel" } } });
  });
  await page.route("**/releases/rel/upload-url", (r) => r.fulfill({ json: { data: { path: r.request().postDataJSON().relativePath, token: "t" } } }));
  await page.route("**/releases/rel/manifest-upload-url", (r) => r.fulfill({ json: { data: { path: "manifest.json", token: "t" } } }));
  await page.route("**/releases/rel/finalize", (r) => {
    const game = games.find((g) => g.id === gameId)!;
    game.current = release;
    game.versions.push(release.version);
    return r.fulfill({ json: { data: {} } });
  });
  await page.route("**/storage/v1/object/upload/sign/**", (r) => {
    if (r.request().method() === "OPTIONS") return r.fallback();
    const path = r.request().url().split("game-builds/")[1].split("?")[0];
    if (path === failOnce) {
      failOnce = undefined;
      return r.fulfill({ status: 400, json: { statusCode: "400", error: "x", message: "awaria" } });
    }
    uploaded.push(path);
    return r.fulfill({ json: { Key: path } });
  });
  return { uploaded, release: () => release };
}

/** After a click on a link the page streams in, so for a moment the form is there twice. */
const formReady = (page: Page) => expect(page.getByLabel("Folder z grą")).toHaveCount(1);

const pixel = (): AdminGame => ({ id: 7, title: "Pixel Courier", thumbnail_url: null, slug: "pixel-courier", status: "published", visibility: "public", current: { version: "1.2.0", executable_path: "Pixel.exe" }, versions: ["1.2.0"] });

test("a new game goes from a Unity folder to the players", async ({ page }, info) => {
  const api = await server(page, [pixel()]);
  await page.goto("/pl/admin/games");
  await expect(page.getByText("Gracze pobierają wersję 1.2.0")).toBeVisible();
  await page.getByRole("link", { name: "Wrzuć nową grę" }).click();
  await formReady(page);
  await page.getByLabel("Nazwa").fill("Nowa gra");
  await page.getByLabel("Folder z grą").setInputFiles(unityBuild(info));
  await expect(page.getByText(/^Build: .*plików: 3$/)).toBeVisible();
  await expect(page.getByText("Grę uruchamia Pixel.exe")).toBeVisible();
  await page.getByRole("button", { name: "Wrzuć grę" }).click();
  await expect(page.getByRole("heading", { name: "Gracze mogą już pobrać grę" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Zobacz stronę gry" })).toHaveAttribute("href", "/pl/games/nowa");
  expect(api.uploaded.sort()).toEqual(["Pixel.exe", "Pixel_Data/level0", "UnityPlayer.dll", "manifest.json"]);
});

test("a new version suggests its number and carries on after a failure", async ({ page }, info) => {
  const api = await server(page, [pixel()], "UnityPlayer.dll");
  await page.goto("/pl/admin/games");
  await page.getByRole("link", { name: "Wrzuć nową wersję: Pixel Courier" }).click();
  await formReady(page);
  await expect(page.getByLabel(/^Teraz jest 1\.2\.0/)).toHaveValue("1.2.1");
  await page.getByLabel("Folder z grą").setInputFiles(unityBuild(info));
  await page.getByRole("button", { name: "Wrzuć nową wersję" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Serwer nie przyjął pliku „UnityPlayer.dll”");
  await page.getByRole("button", { name: "Spróbuj ponownie" }).click();
  await expect(page.getByRole("heading", { name: "Gracze mogą już pobrać grę" })).toBeVisible();
  expect(api.release()).toMatchObject({ version: "1.2.1", executable_path: "Pixel.exe" });
  expect(new Set(api.uploaded).size).toBe(api.uploaded.length); // nothing sent twice
});

test("a hidden game says so at the end and can be shown", async ({ page }, info) => {
  await server(page, []);
  await page.goto("/pl/admin/games/new");
  await page.getByLabel("Nazwa").fill("Tajna gra");
  await page.getByLabel("Folder z grą").setInputFiles(unityBuild(info));
  await page.getByLabel("Pokaż grę graczom od razu po wrzuceniu").uncheck();
  await page.getByRole("button", { name: "Wrzuć grę" }).click();
  await expect(page.getByRole("heading", { name: "Wrzucone, ale gracze jeszcze jej nie widzą" })).toBeVisible();
  await page.getByRole("button", { name: "Pokaż grę graczom" }).click();
  await expect(page.getByRole("heading", { name: "Gracze mogą już pobrać grę" })).toBeVisible();
});

test("a lone .exe gets an explanation", async ({ page }, info) => {
  await page.goto("/pl/admin/games/new");
  const build = page.getByRole("button", { name: "Wrzuć grę" });
  await page.getByLabel("ZIP z grą").setInputFiles(join(unityBuild(info), "Pixel.exe"));
  await expect(page.getByText(/Sam plik \.exe nie wystarczy/)).toBeVisible();
  await expect(build).toBeDisabled();
});
