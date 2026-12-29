import { getTauri } from "@/lib/desktop-games";

// The desktop app's own settings and Windows notifications
// (tss-desktop/src-tauri/src/{settings,notify}.rs). App versions before
// 2.4.0 reject these commands.

export type AppSettings = {
  version: string;
  /** null: not available on this system. */
  autostart: boolean | null;
  closeToTray: boolean;
  notifications: boolean | null;
};

export async function getAppSettings(): Promise<AppSettings | null> {
  return (await getTauri()?.core.invoke<AppSettings>("app_settings_get").catch(() => null)) ?? null;
}

/** Rejects when the app could not save it. */
export async function setAppSetting(setting: Exclude<keyof AppSettings, "version">, on: boolean): Promise<void> {
  await getTauri()?.core.invoke("app_settings_set", { setting, on });
}

/** Shown only while nobody looks at the window; a click opens `path`. */
export async function notifyFromApp(title: string, text: string, path: string): Promise<void> {
  await getTauri()?.core.invoke("app_notify", { title, text, path }).catch(() => {});
}
