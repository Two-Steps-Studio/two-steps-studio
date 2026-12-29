import { getTauri } from "@/lib/desktop-games";

// What the desktop app wants to say (tss-desktop/src-tauri/src/messages.rs),
// shown by components/native-ui/DesktopShell. The app falls back to a system
// window when no page takes the message.

export type AppMessage =
  | { kind: "update-available"; version: string; current: string }
  | { kind: "up-to-date" }
  | { kind: "update-failed"; detail: string };

/** The waiting message, if any. Taking it tells the app that this page shows it. */
export async function takeAppMessage(): Promise<AppMessage | null> {
  // Rejected by app versions before this feature.
  return (await getTauri()?.core.invoke<AppMessage | null>("app_message_take").catch(() => null)) ?? null;
}

export async function answerUpdate(install: boolean): Promise<void> {
  await getTauri()?.core.invoke("app_update_answer", { install }).catch(() => {});
}

function listen<T>(event: string, callback: (payload: T) => void): () => void {
  const listening = getTauri()?.event.listen<T>(event, (e) => callback(e.payload)).catch(() => () => {});
  return () => void listening?.then((stop) => stop());
}

export const onAppMessage = (callback: () => void) => listen("app-message", callback);

/** A file the page downloaded has landed in Downloads, or has not. */
export const onAppDownload = (callback: (file: { name: string; success: boolean }) => void) => listen("app-download", callback);

/** The update on its way; null when its size is unknown. */
export const onUpdateProgress = (callback: (percent: number | null) => void) => listen("app-update-progress", callback);
