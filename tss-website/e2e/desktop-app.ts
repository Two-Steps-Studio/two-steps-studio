import type { Page } from "@playwright/test";

/**
 * The page as the desktop app shows it: <html data-desktop="tauri"> and a
 * stand-in for the app. `answers`: what each command returns, null for the
 * rest. The app's message is handed out once.
 */
export async function asDesktopApp(page: Page, answers: Record<string, unknown> = {}) {
  await page.addInitScript((answers) => {
    const mark = () => (document.documentElement.dataset.desktop = "tauri");
    if (document.documentElement) mark();
    else new MutationObserver((_, o) => document.documentElement && (mark(), o.disconnect())).observe(document, { childList: true });
    const listeners: Record<string, (e: { payload: unknown }) => void> = {};
    const w = window as unknown as Record<string, unknown>;
    w.calls = [];
    w.emit = (event: string, payload: unknown) => listeners[event]?.({ payload });
    w.__TAURI__ = {
      core: {
        invoke: async (cmd: string, args: unknown) => {
          (w.calls as unknown[]).push([cmd, args]);
          const answer = answers[cmd] ?? null;
          if (cmd === "app_message_take") delete answers[cmd];
          return answer;
        },
      },
      event: { listen: async (event: string, cb: (e: { payload: unknown }) => void) => ((listeners[event] = cb), () => {}) },
    };
  }, answers);
}

/** [command, arguments] of everything the page asked the app for. */
export const appCalls = (page: Page) => page.evaluate(() => (window as unknown as { calls: [string, unknown][] }).calls);

export const emitFromApp = (page: Page, event: string, payload: unknown) =>
  page.evaluate(([e, p]) => (window as unknown as { emit: (e: string, p: unknown) => void }).emit(e as string, p), [event, payload] as const);
