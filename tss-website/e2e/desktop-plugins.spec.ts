import { expect, test, type Page } from "@playwright/test";

// /records/plugins as the desktop app shows it, with a stand-in for the
// app's plugin manager (tss-desktop/src-tauri/src/plugins.rs). The two
// plugins come from the mock's GitHub releases: CineView 1.3.0 and
// VoiceShift 1.1.0.

type Installed = { slug: string; version: string | null }[];
type Outcome = { success: boolean; error?: string; program?: string };

async function asDesktopApp(page: Page, options: { installed?: Installed; supported?: boolean; oldApp?: boolean; outcome?: Outcome } = {}) {
  await page.addInitScript((o) => {
    const mark = () => (document.documentElement.dataset.desktop = "tauri");
    if (document.documentElement) mark();
    else new MutationObserver((_, ob) => document.documentElement && (mark(), ob.disconnect())).observe(document, { childList: true });
    let installed = o.installed ?? [];
    let onBusy: (e: { payload: unknown }) => void = () => {};
    const w = window as unknown as Record<string, unknown>;
    const calls: unknown[] = (w.calls = []);
    w.busy = (payload: unknown) => onBusy({ payload });
    w.__TAURI__ = {
      core: {
        invoke: async (cmd: string, args: { slug: string }) => {
          if (o.oldApp && cmd.startsWith("plugin_")) throw new Error(`Command ${cmd} not found`);
          if (!cmd.startsWith("plugin_")) return null;
          if (cmd === "plugin_get_installed") return { supported: o.supported ?? true, installed, busy: null };
          calls.push([cmd, args?.slug]);
          await new Promise((done) => (w.finish = done));
          const outcome = o.outcome ?? { success: true };
          if (outcome.success) {
            installed = installed.filter((i) => i.slug !== args.slug);
            if (cmd === "plugin_install") installed.push({ slug: args.slug, version: "1.3.0" });
          }
          onBusy({ payload: null });
          return outcome;
        },
      },
      event: { listen: async (event: string, cb: typeof onBusy) => (event === "plugin-busy" && (onBusy = cb), () => {}) },
    };
  }, options);
  await page.goto("/pl/records/plugins");
}

const run = (page: Page, name: "busy" | "finish", payload?: unknown) =>
  page.evaluate(([n, p]) => (window as unknown as Record<string, (p: unknown) => void>)[n as string](p), [name, payload] as const);
const calls = (page: Page) => page.evaluate(() => (window as unknown as { calls: unknown[] }).calls);
const card = (page: Page, name: string) => page.getByRole("article").filter({ has: page.getByRole("heading", { name }) });

test("a plugin is installed with its progress shown", async ({ page }) => {
  await asDesktopApp(page);
  await expect(page.getByText("Nie masz jeszcze żadnej z tych wtyczek")).toBeVisible();
  const cineview = card(page, "CineView");
  await expect(cineview.getByRole("link", { name: /Instalator|ZIP/ })).toHaveCount(0);
  await cineview.getByRole("button", { name: "Zainstaluj" }).click();
  await expect.poll(() => calls(page)).toEqual([["plugin_install", "cineview"]]);

  await run(page, "busy", { slug: "cineview", phase: "downloading", percent: 40 });
  await expect(cineview.getByText("Pobieranie 40%")).toBeVisible();
  await expect(card(page, "VoiceShift").getByRole("button", { name: "Zainstaluj" })).toBeDisabled();
  await run(page, "busy", { slug: "cineview", phase: "installing", percent: 100 });
  await expect(cineview.getByText("Windows może zapytać o zgodę")).toBeVisible();

  await run(page, "finish");
  await expect(cineview.getByText("Zainstalowana, wersja 1.3.0")).toBeVisible();
  await expect(cineview.getByText("Przeskanuj wtyczki w swoim DAW")).toBeVisible();
  await expect(page.getByText("Na tym komputerze: 1 z 2. Wszystko aktualne.")).toBeVisible();
});

test("an older version offers the update, a hand-made copy an install", async ({ page }) => {
  await asDesktopApp(page, { installed: [{ slug: "cineview", version: "1.2.0" }, { slug: "voiceshift", version: null }] });
  await expect(page.getByText("Na tym komputerze: 2 z 2. Do aktualizacji: 1.")).toBeVisible();
  await expect(card(page, "CineView").getByRole("button", { name: "Aktualizuj do 1.3.0" })).toBeVisible();
  await expect(card(page, "VoiceShift").getByText("Skopiowana ręcznie")).toBeVisible();
  await expect(card(page, "VoiceShift").getByRole("button", { name: "Odinstaluj" })).toHaveCount(0);
});

test("a DAW that has the plugin open is named", async ({ page }) => {
  await asDesktopApp(page, { installed: [{ slug: "cineview", version: "1.2.0" }], outcome: { success: false, error: "in-use", program: "FL Studio" } });
  await card(page, "CineView").getByRole("button", { name: "Aktualizuj do 1.3.0" }).click();
  await expect.poll(async () => (await calls(page)).length).toBe(1);
  await run(page, "finish");
  await expect(card(page, "CineView").getByRole("alert")).toContainText("FL Studio używa teraz tej wtyczki");
  await expect(card(page, "CineView").getByRole("button", { name: "Aktualizuj do 1.3.0" })).toBeEnabled();
});

test("uninstalling a plugin asks first", async ({ page }) => {
  await asDesktopApp(page, { installed: [{ slug: "cineview", version: "1.3.0" }] });
  await card(page, "CineView").getByRole("button", { name: "Odinstaluj" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Odinstalować CineView?");
  expect(await calls(page)).toEqual([]);
  await page.getByRole("alertdialog").getByRole("button", { name: "Odinstaluj" }).click();
  await expect.poll(() => calls(page)).toEqual([["plugin_uninstall", "cineview"]]);
  await run(page, "finish");
  await expect(card(page, "CineView").getByRole("button", { name: "Zainstaluj" })).toBeVisible();
});

for (const [where, options] of [["an app without the plugin manager", { oldApp: true }], ["the app on Linux", { supported: false }]] as const) {
  test(`${where} keeps the download links`, async ({ page }) => {
    await asDesktopApp(page, options);
    await expect(card(page, "CineView").getByRole("link", { name: /^Instalator CineView/ })).toBeVisible();
  });
}

test("a browser gets download links, and the app its list of installers", async ({ page, request }) => {
  await page.goto("/pl/records/plugins");
  await expect(card(page, "CineView").getByRole("link", { name: /Instalator|ZIP/ })).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Zainstaluj" })).toHaveCount(0);
  const list = await (await request.get("/api/plugins")).json();
  expect(list.data).toContainEqual({ slug: "cineview", version: "1.3.0", installer: { assetId: 101, size: 7584378, sha256: "a".repeat(64) } });
});
