import { expect, test, type Page } from "@playwright/test";
import { appCalls, asDesktopApp as asGameApp, emitFromApp } from "./desktop-app";
import { logIn } from "./session";

// The site as the desktop app shows it: <html data-desktop="tauri"> and a
// stand-in for the app's game manager (tss-desktop/src-tauri/src/games.rs).

/** Signed in, with an account that remembers what is added to it. */
async function withAccount(page: Page, gameIds: number[]) {
  await logIn(page);
  await page.route("**/api/user/games*", (r) => {
    const { method, url, body } = { method: r.request().method(), url: new URL(r.request().url()), body: r.request().postDataJSON() };
    if (method === "POST") gameIds.push(body.gameId);
    if (method === "DELETE") gameIds.splice(gameIds.indexOf(Number(url.searchParams.get("gameId"))), 1);
    return r.fulfill({ json: { available: true, gameIds } });
  });
}

async function asDesktopApp(page: Page, options: { release: boolean }) {
  await page.addInitScript(() => {
    const mark = () => (document.documentElement.dataset.desktop = "tauri");
    if (document.documentElement) mark();
    else new MutationObserver((_, o) => document.documentElement && (mark(), o.disconnect())).observe(document, { childList: true });
    const listeners: Record<string, (e: { payload: unknown }) => void> = {};
    const w = window as unknown as Record<string, unknown>;
    w.calls = [];
    w.emit = (event: string, payload: unknown) => listeners[event]?.({ payload });
    let library: Record<string, unknown> = {};
    w.finishInstall = (gameId: string) => {
      library = { [gameId]: { gameId, version: "1.2.0", installDir: "/gry/Pixel Courier" } };
      (w.emit as (e: string, p: unknown) => void)("game-sync-complete", { gameId });
    };
    w.__TAURI__ = {
      core: {
        invoke: async (cmd: string, args: { payload?: { mode: string; installDir: string } }) => {
          (w.calls as unknown[]).push([cmd, args?.payload?.installDir]);
          if (cmd === "game_get_library") return { success: true, library };
          if (cmd === "game_suggest_install_dir") return "/home/kenic/Games/Two Steps Studio/Pixel Courier";
          if (cmd === "game_choose_install_dir") return { canceled: false, path: "/gry/Pixel Courier" };
          if (cmd === "game_get_status") return { status: "idle" };
          return { success: true };
        },
      },
      event: { listen: async (event: string, cb: (e: { payload: unknown }) => void) => ((listeners[event] = cb), () => {}) },
    };
  });
  await gameRelease(page, options.release);
}

async function gameRelease(page: Page, release: boolean) {
  const json = (data: unknown) => ({ json: { success: true, data } });
  await page.route("**/api/games/*/releases/current*", (r) => r.fulfill(json(release ? { id: "r1", version: "1.2.0" } : null)));
  await page.route("**/api/games/*/releases/r1/manifest", (r) =>
    r.fulfill(json({ version: "1.2.0", executable_path: "Game.exe", manifest: { files: [{ path: "Game.exe", size: 10, sha256: "a".repeat(64) }] } })));
  await page.route("**/api/games/*/releases/r1/signed-urls", (r) =>
    r.fulfill(json({ urls: [{ path: "Game.exe", signedUrl: "https://x.supabase.co/f" }], failed: [] })));
}

/** Starts the install, in a folder other than the suggested one. */
async function install(page: Page) {
  await page.getByRole("button", { name: "Pobierz i zainstaluj" }).click();
  const question = page.getByRole("alertdialog");
  await expect(question).toContainText("/home/kenic/Games/Two Steps Studio/Pixel Courier");
  await question.getByRole("button", { name: "Zmień folder" }).click();
  await expect(question).toContainText("/gry/Pixel Courier");
  await question.getByRole("button", { name: "Zainstaluj" }).click();
}

const emit = (page: Page, event: string, payload: object) =>
  page.evaluate(([e, p]) => (window as unknown as { emit: (e: string, p: unknown) => void }).emit(e as string, p), [event, payload] as const);
const calls = (page: Page) => page.evaluate(() => (window as unknown as { calls: [string, string?][] }).calls);

test("a failed install says why and retries in the same folder", async ({ page }) => {
  await asDesktopApp(page, { release: true });
  await withAccount(page, [7]);
  await page.goto("/pl/games/pixel-courier");
  await install(page);
  await expect.poll(async () => (await calls(page)).filter(([c]) => c === "game_sync_start").length).toBe(1);
  await emit(page, "game-sync-error", { gameId: "7", error: "Brak miejsca na dysku" });
  await expect(page.getByText("Brak miejsca na dysku")).toBeVisible();

  await page.getByRole("button", { name: "Spróbuj ponownie" }).click();
  await expect.poll(async () => (await calls(page)).filter(([c]) => c === "game_sync_start")).toEqual([
    ["game_sync_start", "/gry/Pixel Courier"],
    ["game_sync_start", "/gry/Pixel Courier"],
  ]);
  expect((await calls(page)).filter(([c]) => c === "game_choose_install_dir")).toHaveLength(1);
});

test("uninstalling asks first", async ({ page }) => {
  await asDesktopApp(page, { release: true });
  await withAccount(page, [7]);
  await page.goto("/pl/games/pixel-courier");
  await install(page);
  await expect.poll(async () => (await calls(page)).some(([c]) => c === "game_sync_start")).toBe(true);
  await page.evaluate(() => (window as unknown as { finishInstall: (id: string) => void }).finishInstall("7"));
  await page.getByRole("button", { name: "Odinstaluj" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Odinstalować Pixel Courier?");
  expect((await calls(page)).some(([c]) => c === "game_uninstall")).toBe(false);
  await page.getByRole("alertdialog").getByRole("button", { name: "Odinstaluj" }).click();
  await expect.poll(async () => (await calls(page)).some(([c]) => c === "game_uninstall")).toBe(true);
});

test("a signed-out player is sent to sign in, not to pick a folder", async ({ page }) => {
  await asDesktopApp(page, { release: true });
  await page.route("**/api/games/*/releases/current*", (r) => r.fulfill({ status: 401, json: { error: "Wymagane logowanie" } }));
  await page.goto("/pl/games/pixel-courier");
  await expect(page.getByRole("link", { name: "Zaloguj się, żeby dodać" })).toHaveAttribute("href", "/pl/login?next=%2Fpl%2Fgames%2Fpixel-courier");
});

test("a game goes on the account first, then installs", async ({ page }) => {
  await asDesktopApp(page, { release: true });
  await withAccount(page, []);
  await page.goto("/pl/games/pixel-courier");
  await expect(page.getByRole("button", { name: "Dodaj do konta" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Pobierz i zainstaluj" })).toHaveCount(0);
  await page.getByRole("button", { name: "Dodaj do konta" }).click();
  await expect(page.getByText("Masz tę grę na koncie")).toBeVisible();
  await install(page);
  await expect.poll(async () => (await calls(page)).some(([c]) => c === "game_sync_start")).toBe(true);
});

test("a game that could not be added says so and stays off the account", async ({ page }) => {
  await asDesktopApp(page, { release: true });
  await withAccount(page, []);
  await page.route("**/api/user/games", (r) => (r.request().method() === "POST" ? r.fulfill({ status: 500, json: { error: "x" } }) : r.fallback()));
  await page.goto("/pl/games/pixel-courier");
  await page.getByRole("button", { name: "Dodaj do konta" }).click();
  await expect(page.getByText("Nie udało się dodać gry. Spróbuj ponownie.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Dodaj do konta" })).toBeEnabled();
});

test("without the account list games install as before", async ({ page }) => {
  await asDesktopApp(page, { release: true });
  await logIn(page);
  await page.route("**/api/user/games", (r) => r.fulfill({ json: { available: false, gameIds: [] } }));
  await page.goto("/pl/games/pixel-courier");
  await expect(page.getByRole("button", { name: "Pobierz i zainstaluj" })).toBeEnabled();
});

test("the library shows the account's games in a browser too, and lets them go", async ({ page }) => {
  await withAccount(page, [7]);
  await page.goto("/pl/games/library");
  await expect(page.getByText("Pixel Courier")).toBeVisible();
  await page.getByRole("button", { name: "Usuń z konta" }).click();
  await expect(page.getByText("Nie masz jeszcze żadnej gry")).toBeVisible();
});

test("a game with no version for this system says so", async ({ page }) => {
  await asDesktopApp(page, { release: false });
  await withAccount(page, [7]);
  await page.goto("/pl/games/pixel-courier");
  await expect(page.getByText("Ta gra nie ma jeszcze wersji na Twój system.")).toBeVisible();
});

test("the app does not offer its own download", async ({ page }) => {
  await page.goto("/pl");
  await expect(page.getByRole("link", { name: "Pobierz aplikację" }).first()).toBeVisible();
  await asDesktopApp(page, { release: true });
  await page.goto("/pl");
  await expect(page.getByRole("link", { name: "Pobierz aplikację" })).toHaveCount(0);
});

test("a Discord connection started in the app goes back to the app", async ({ request }) => {
  const callback = "/api/integrations/discord/callback?code=c&state=desktop.abc";
  const outside = await request.get(callback, { maxRedirects: 0 });
  expect(outside.headers().location).toBe("tss://api/integrations/discord/callback?code=c&state=desktop.abc&app=1");
  // Back in the app without a matching cookie: refused, not bounced again.
  const inApp = await request.get(`${callback}&app=1`, { maxRedirects: 0 });
  expect(inApp.headers().location).toBe("/settings?error=invalid_state");
});

// Built from request.url these sent people to https://0.0.0.0:3000 in Docker.
test("a sign-in callback stays on the site's own address", async ({ request }) => {
  const res = await request.get("/auth/callback?code=wrong", { maxRedirects: 0 });
  expect(res.headers().location).toBe("/login?error=oauth_failed");
});

test("a sign-in that did not finish is explained on the login page", async ({ page }) => {
  await page.goto("/pl/login?error=oauth_failed");
  await expect(page.getByText("Logowanie nie zostało dokończone. Spróbuj jeszcze raz.")).toBeVisible();
});

// tss-desktop/src-tauri/src/titlebar.js draws them over the header on Windows.
test("the app's window buttons do not cover the header", async ({ page }) => {
  await asDesktopApp(page, { release: true });
  await page.addInitScript({ path: "../tss-desktop/src-tauri/src/titlebar.js" });
  await page.goto("/pl/games");
  const buttons = await page.locator("tss-window-buttons").boundingBox();
  const last = await page.locator(".window-bar-content:visible a").last().boundingBox();
  expect(buttons).toMatchObject({ y: 0, height: 64 });
  expect(last!.x + last!.width).toBeLessThanOrEqual(buttons!.x);
  expect(last!.y + last!.height).toBeLessThanOrEqual(64);
});

/** The app with an install of Pixel Courier that was cut off. */
async function withUnfinished(page: Page) {
  await asGameApp(page, {
    game_get_library: { success: true, library: {}, unfinished: { "7": { gameId: "7", installDir: "/gry/Pixel Courier" } } },
    game_get_status: { status: "idle" },
    game_sync_start: { success: true },
    game_uninstall: { success: true },
  });
  await gameRelease(page, true);
  await withAccount(page, [7]);
}

test("an install that was cut off goes on in its folder", async ({ page }) => {
  await withUnfinished(page);
  await page.goto("/pl/games/pixel-courier");
  await page.getByRole("button", { name: "Dokończ pobieranie" }).click();
  await expect.poll(async () => (await appCalls(page)).find(([c]) => c === "game_sync_start")?.[1]).toMatchObject({
    payload: { mode: "install", installDir: "/gry/Pixel Courier" },
  });
  expect((await appCalls(page)).some(([c]) => c === "game_suggest_install_dir")).toBe(false);
});

test("what an unfinished install brought can be removed", async ({ page }) => {
  await withUnfinished(page);
  await page.goto("/pl/games/pixel-courier");
  await page.getByRole("button", { name: "Usuń pobrane pliki" }).click();
  await expect.poll(async () => (await appCalls(page)).some(([c]) => c === "game_uninstall")).toBe(true);
});

test("a download shows on the pages that do not show it themselves", async ({ page }) => {
  await withUnfinished(page);
  const progress = { gameId: "7", name: "Pixel Courier", phase: "downloading", fileIndex: 1, fileCount: 2, currentFile: "a", bytesDone: 420, bytesTotal: 1000 };
  const card = page.getByRole("link", { name: /Pixel Courier.*42%/ });

  await page.goto("/pl/games/pixel-courier");
  await expect(page.getByRole("button", { name: "Dokończ pobieranie" })).toBeVisible();
  await emitFromApp(page, "game-sync-progress", progress);
  await expect(page.getByRole("progressbar")).toHaveCount(1);
  await expect(card).toHaveCount(0);

  await page.goto("/pl/contact");
  await expect.poll(async () => (await appCalls(page)).some(([c]) => c === "app_message_take")).toBe(true);
  await emitFromApp(page, "game-sync-progress", progress);
  await expect(card).toHaveAttribute("href", "/pl/games/library");
  await emitFromApp(page, "game-sync-complete", { gameId: "7" });
  await expect(card).toHaveCount(0);
  await page.getByRole("button", { name: "Graj" }).click();
  await expect.poll(async () => (await appCalls(page)).some(([c]) => c === "game_launch")).toBe(true);
});

test("the end of an install and a slow start of a game say what is going on", async ({ page }) => {
  await asDesktopApp(page, { release: true });
  await withAccount(page, [7]);
  await page.goto("/pl/games/pixel-courier");
  await install(page);
  await expect.poll(async () => (await calls(page)).some(([c]) => c === "game_sync_start")).toBe(true);
  await emit(page, "game-sync-progress", { gameId: "7", phase: "finalizing", fileIndex: 1, fileCount: 2, currentFile: "", bytesDone: 10, bytesTotal: 10 });
  await expect(page.getByRole("button", { name: "Kończenie instalacji..." })).toBeDisabled();

  await page.evaluate(() => {
    const w = window as unknown as { finishInstall: (id: string) => void; started: () => void; __TAURI__: { core: { invoke: (c: string, a: unknown) => Promise<unknown> } } };
    const invoke = w.__TAURI__.core.invoke;
    w.__TAURI__.core.invoke = (cmd, args) =>
      cmd === "game_launch" ? new Promise((ok) => (w.started = () => ok({ success: true, pid: 5 }))) : invoke(cmd, args);
    w.finishInstall("7");
  });
  await page.getByRole("button", { name: "Graj" }).click();
  await expect(page.getByRole("button", { name: "Uruchamianie..." })).toBeDisabled();
  await page.evaluate(() => (window as unknown as { started: () => void }).started());
  await expect(page.getByRole("button", { name: "Gra uruchomiona" })).toBeDisabled();
});
